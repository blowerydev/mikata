/** Small problems that were found while hydration was reviewed. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { _createComponent, hydrate, lazy, render, transition, transitionGroup } from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { createQuery } from '@mikata/store';
import { renderToStream, renderToString } from '@mikata/server';
import { Menu } from '@mikata/ui';
import { compileApp, mountHydrated } from './compile-app';

let disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers) dispose();
  disposers = [];
  document.body.textContent = '';
});

function container(html = ''): HTMLElement {
  const element = document.createElement('div');
  element.innerHTML = html;
  document.body.append(element);
  return element;
}
const el = (tag: string, text = ''): HTMLElement => {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
};
const later = () => new Promise((resolve) => setTimeout(resolve));

describe('Menu', () => {
  it('lets clicks on its target through, and still opens and closes', () => {
    const clicks: string[] = [];
    const root = container();
    const target = el('button', 'Open');
    disposers.push(render(() => _createComponent(Menu as never, { target, items: [{ label: 'A' }] } as never), root));
    document.addEventListener('click', () => clicks.push('document'), { once: true });
    target.click();
    expect(clicks).toEqual(['document']);
    expect(target.getAttribute('aria-expanded')).toBe('true');
    target.click();
    expect(target.getAttribute('aria-expanded')).toBe('false');
    target.click();
    document.body.click();
    expect(target.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('lazy()', () => {
  const Real = () => el('section', 'content');

  it('keeps what the server rendered until the component has loaded', async () => {
    const onServer = lazy(async () => ({ default: Real }));
    await onServer.preload();
    const { html } = await renderToString(() => _createComponent(onServer, {}));
    expect(html).toContain('<section>content</section>');

    let finish!: () => void;
    const onClient = lazy(() => new Promise<{ default: typeof Real }>((resolve) => {
      finish = () => resolve({ default: Real });
    }), { fallback: () => el('i', 'loading') });
    const root = container(html);
    const server = root.querySelector('section');
    disposers.push(hydrate(() => _createComponent(onClient, {}), root));
    expect(root.querySelector('section')).toBe(server);
    expect(root.textContent).toBe('content');
    finish();
    await later();
    expect(root.textContent).toBe('content');
    expect(root.querySelectorAll('section')).toHaveLength(1);
    expect(root.querySelector('section')).not.toBe(server);
  });

  it('builds its own fallback if the server was still loading too', async () => {
    const clicked = vi.fn();
    const build = () => _createComponent(lazy(() => new Promise<never>(() => {}), {
      fallback: () => {
        const button = el('button', 'loading');
        button.addEventListener('click', clicked);
        return button;
      },
    }), {});
    const { html } = await renderToString(build);
    const root = container(html);
    disposers.push(hydrate(build, root));
    root.querySelector('button')!.click();
    expect(root.textContent).toBe('loading');
    expect(clicked).toHaveBeenCalledOnce();
  });

  it('keeps it if loading fails and there is nothing to show for that', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = container('<section>content</section>');
    disposers.push(hydrate(() => _createComponent(lazy(() => Promise.reject(new Error('offline'))), {}), root));
    await later();
    expect(root.textContent).toBe('content');
    error.mockRestore();
  });
});

it('a leaving transitionGroup() row stays between the others', async () => {
  const [items, setItems] = signal(['a', 'b', 'c']);
  const root = container();
  let done!: () => void;
  disposers.push(render(() => {
    const list = el('ul');
    list.append(transitionGroup(items, (item) => el('li', item), { onLeave: (_, finish) => { done = finish; } } as never));
    return list;
  }, root));
  setItems(['a', 'c']);
  flushSync();
  expect(root.textContent).toBe('abc');
  setItems(['a', 'd', 'c']);
  flushSync();
  expect(root.textContent!.replace('b', '')).toBe('adc');
  expect(root.textContent!.indexOf('b')).toBeGreaterThan(0);
  done();
  await later();
  expect(root.textContent).toBe('adc');
});

it('an out-in transition() puts the next branch where the last one was', async () => {
  const [on, setOn] = signal(true);
  const root = container();
  disposers.push(render(() => {
    const main = el('main');
    main.append(transition(on, () => el('b', '1'), () => el('i', '2'), {
      mode: 'out-in', onLeave: (node: Element, done?: () => void) => { node.remove(); done?.(); },
    } as never), el('p', 'after'));
    return main;
  }, root));
  setOn(false);
  flushSync();
  await later();
  await later();
  expect(root.textContent).toBe('2after');
});

describe('in a table', () => {
  const rows = '<table><tbody><tr><td>head</td></tr>{CONTENT}</tbody></table>';

  it('hydrates show() with keepAlive', async () => {
    const [on, setOn] = signal(true);
    const page = await mountHydrated(compileApp(
      rows.replace('CONTENT', 'show(on, () => <tr><td>{"yes"}</td></tr>, () => <tr><td>no</td></tr>, { keepAlive: true })'),
      { ...runtime, on },
    ));
    disposers.push(page.dispose);
    const body = page.container.querySelector('tbody')!;
    expect(page.container.textContent).toBe('headyes');
    expect(body.querySelectorAll('tr')).toHaveLength(2);
    setOn(false);
    flushSync();
    expect(body.querySelectorAll('tr')).toHaveLength(3);
    setOn(true);
    flushSync();
    expect(body.querySelectorAll('tr')).toHaveLength(3);
  });

  it('streams Suspense in place', async () => {
    const cell = (text: string) => {
      const row = document.createElement('tr');
      row.appendChild(document.createElement('td')).textContent = text;
      return row;
    };
    const build = () => {
      const table = document.createElement('table');
      table.appendChild(document.createElement('tbody')).appendChild(_createComponent(runtime.Suspense as never, {
        fallback: () => cell('wait'),
        children: () => cell(createQuery({ key: () => 'rows', fn: async () => 'ready', suspend: true }).data() ?? ''),
      } as never) as Node);
      return table;
    };
    const reader = renderToStream(build).getReader();
    let html = '';
    for (let part = await reader.read(); !part.done; part = await reader.read()) html += new TextDecoder().decode(part.value);
    const root = container(html);
    const body = root.querySelector('tbody')!;
    expect(body.textContent).toBe('wait');
    expect(body.querySelectorAll('tr')).toHaveLength(1);
    for (const { textContent: code } of root.querySelectorAll('script')) if (code!.includes('replaceWith')) new Function(code!)();
    expect(body.querySelectorAll('tr > td')).toHaveLength(1);
    expect(body.textContent).toBe('ready');
    expect(body.querySelector('template, mkt-slot')).toBeNull();
    for (const element of root.querySelectorAll('script, template')) element.remove();

    const row = body.querySelector('tr');
    const query = { data: () => 'ready' };
    disposers.push(hydrate(compileApp(
      '<table><tbody><Suspense fallback={() => <tr><td>wait</td></tr>}><tr><td>{query.data()}</td></tr></Suspense></tbody></table>',
      { ...runtime, query },
    ), root));
    expect(root.querySelector('tr')).toBe(row);
    expect(root.querySelectorAll('tr > td')).toHaveLength(1);
    expect(root.textContent).toBe('ready');
  });
});

it('style and class are not written twice', async () => {
  const { html } = await renderToString(() => {
    const element = el('p');
    element.setAttribute('style', 'color: red');
    element.style.top = '0';
    element.setAttribute('class', 'a');
    element.className += ' b';
    expect(element.getAttribute('class')).toBe('a b');
    expect(element.getAttribute('style')).toContain('color: red');
    return element;
  });
  expect(html.match(/style=/g)).toHaveLength(1);
  expect(html).toContain('class="a b"');
  expect(html).toContain('top: 0');
});
