/** Problems that an independent review of the hydration work found. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { lazy } from '@mikata/runtime';
import { flushSync, onCleanup, signal } from '@mikata/reactivity';
import { renderToStream, renderToString } from '@mikata/server';
import { createQuery } from '@mikata/store';
import * as ui from '@mikata/ui';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });

let mounted: Mounted[] = [];
beforeEach(() => { mounted = []; });
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  document.body.textContent = '';
});

describe.each(Object.entries({ client: mountClient, hydrated: mountHydrated }))('%s', (_, mount) => {
  async function show(jsx: string, scope: Record<string, unknown> = {}, helpers = ''): Promise<HTMLElement> {
    const page = await mount(compileApp(jsx, { ...runtime, ...ui, ...scope }, helpers));
    mounted.push(page);
    document.body.append(page.container);
    return page.container;
  }
  const open = (root: Element) => [...root.querySelectorAll<HTMLElement>('.mkt-menu__dropdown')].map((el) => !el.hidden);

  describe('Menu', () => {
    it('opens when the click replaces what was clicked', async () => {
      const [n, setN] = signal(0);
      const root = await show(
        `<Menu target={<button>{n() % 2 ? <i>up</i> : <i>down</i>}</button>} items={[{ label: 'A' }]} />`, { n },
      );
      root.querySelector('button')!.addEventListener('click', () => { setN(n() + 1); flushSync(); });
      root.querySelector('i')!.click();
      expect(open(root)).toEqual([true]);
      root.querySelector('i')!.click();
      expect(open(root)).toEqual([false]);
    });

    it('takes the focus back only if it had it', async () => {
      const root = await show(`<main>
        <Menu target={<button id="one">1</button>} items={[{ label: 'A' }]} />
        <Menu target={<button id="two">2</button>} items={[{ label: 'B' }]} /><input /></main>`);
      const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
      click('#one');
      click('#two');
      expect(open(root)).toEqual([false, true]);
      expect(document.activeElement!.textContent).toBe('B');
      const input = root.querySelector('input')!;
      input.focus();
      input.click();
      expect(open(root)).toEqual([false, false]);
      expect(document.activeElement).toBe(input);
      click('#one');
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(document.activeElement!.id).toBe('one');
      click('#one');
      document.body.click();
      expect(document.activeElement!.id).toBe('one');
    });

    it('stays open on an item click with closeOnItemClick={false}', async () => {
      const hit = vi.fn();
      const root = await show(
        `<Menu closeOnItemClick={false} target={<button>m</button>} items={[{ label: 'A', onClick: hit }, { type: 'label', label: 'L' }]} />`, { hit },
      );
      root.querySelector('button')!.click();
      root.querySelector<HTMLElement>('.mkt-menu__item')!.click();
      expect(hit).toHaveBeenCalledOnce();
      expect(open(root)).toEqual([true]);
    });
  });

  it.each([
    ['children of a component', '<Plain>{n() % 2 ? <i>other</i> : frag}<b>b</b></Plain>'],
    ['an element', '<section>{n() % 2 ? <i>other</i> : frag}<b>b</b></section>'],
    ['a fragment', '<>{n() % 2 ? <i>other</i> : frag}<b>b</b></>'],
    ['an array', '<Plain>{n() % 2 ? <i>other</i> : [frag, null]}<b>b</b></Plain>'],
  ])('a fragment that was made before shows each time in %s', async (_name, jsx) => {
    const [n, setN] = signal(0);
    const [m, setM] = signal(0);
    const root = await show('<App2 />', { n, m }, `
      function Plain(props) { return <p>{props.children}</p>; }
      function App2() { const frag = <>z<u>er</u>{m()}{show(() => m() % 2, () => <s>odd</s>)}</>; return <main>${jsx}</main>; }`);
    const u = root.querySelector('u');
    expect(root.textContent).toBe('zer0b');
    setN(1); flushSync();
    expect(root.textContent).toBe('otherb');
    setM(1); flushSync();
    expect(root.textContent).toBe('otherb');
    setN(2); flushSync();
    expect(root.textContent).toBe('zer1oddb');
    expect(root.querySelector('u')).toBe(u);
    setM(2); flushSync();
    expect(root.textContent).toBe('zer2b');
    setN(3); flushSync();
    setN(4); flushSync();
    expect(root.textContent).toBe('zer2b');
  });

  it('Stepper shows a step that is a fragment again', async () => {
    const [active, setActive] = signal(0);
    const root = await show(
      '<Stepper active={active()} steps={[{ children: <>z<b>er</b>o</> }, { children: <p>one</p> }]} completedContent={<>do<b>ne</b></>} />', { active },
    );
    const text = () => root.querySelector('.mkt-stepper__content')!.textContent;
    const seen = [text()];
    for (const step of [1, 0, 2, 1, 2, 0]) { setActive(step); flushSync(); seen.push(text()); }
    expect(seen).toEqual(['zero', 'one', 'zero', 'done', 'one', 'done', 'zero']);
  });

  it('HoverCard disposes its children with the app', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const [n, setN] = signal(1);
      const reads = vi.fn();
      const cleaned = vi.fn();
      const root = await show('<HoverCard target={<button>t</button>}>{read()}<b>x</b><Kid /></HoverCard>', {
        read: () => { reads(); return n(); }, cleaned, onCleanup,
      }, 'function Kid() { onCleanup(cleaned); return <u>kid</u>; }');
      root.querySelector('.mkt-hover-card')!.dispatchEvent(new Event('mouseenter'));
      vi.advanceTimersByTime(200);
      expect(root.textContent).toBe('t1xkid');
      setN(2); flushSync();
      expect(root.textContent).toBe('t2xkid');
      for (const { dispose } of mounted.splice(0)) dispose();
      expect(cleaned).toHaveBeenCalledOnce();
      const count = reads.mock.calls.length;
      setN(3); flushSync();
      expect(reads).toHaveBeenCalledTimes(count);
    } finally {
      vi.useRealTimers();
    }
  });
});

const later = () => new Promise((resolve) => setTimeout(resolve));

describe('lazy()', () => {
  it.each([
    ['a fragment', 'Two', '12'],
    ['a list', 'Rows', 'abc'],
  ])('keeps all that the server rendered for %s', async (_name, name, text) => {
    const helpers = `
      function Two() { return <><a>1</a><b>2</b></>; }
      function Rows() { return each(() => ['a', 'b', 'c'], (x) => <i>{x}</i>); }
      export const Real = ${name};`;
    let finish!: () => void;
    const build = (Lazy: unknown) => compileApp('<main><Lazy /><p>after</p></main>', { ...runtime, Lazy });
    const real = compileApp(`<${name} />`, { ...runtime }, helpers);
    const onServer = lazy(async () => ({ default: real }));
    await onServer.preload();
    const { html } = await renderToString(build(onServer));
    const container = document.createElement('div');
    container.innerHTML = html;
    const onClient = lazy(() => new Promise<{ default: () => Node }>((resolve) => { finish = () => resolve({ default: real }); }),
      { fallback: () => document.createTextNode('loading') });
    const p = container.querySelector('p');
    mounted.push({ container, dispose: runtime.hydrate(build(onClient), container) });
    expect(container.textContent).toBe(`${text}after`);
    finish();
    await later();
    expect(container.textContent).toBe(`${text}after`);
    expect(container.querySelector('p')).toBe(p);

    // Loaded in both, it takes over the server's nodes.
    const loaded = document.createElement('div');
    loaded.innerHTML = html;
    const first = loaded.querySelector('a, i');
    mounted.push({ container: loaded, dispose: runtime.hydrate(build(onServer), loaded) });
    expect(loaded.textContent).toBe(`${text}after`);
    expect(loaded.querySelector('a, i')).toBe(first);
  });

  it('shows up as the only child of a Suspense that was pending while it loaded', async () => {
    let arrive!: (value: string) => void;
    const mount = vi.fn();
    const Lazy = lazy(async () => ({ default: compileApp('<Inner />', { ...runtime, mount }, 'function Inner() { onMount(mount); return <b>here</b>; }') }));
    const page = mountClient(compileApp('<main><Suspense fallback={<i>wait</i>}>{setup()}</Suspense></main>', {
      ...runtime,
      setup: () => {
        createQuery({ key: () => 'lazy-in-suspense', fn: () => new Promise<string>((resolve) => { arrive = resolve; }), suspend: true });
        return Lazy({});
      },
    }));
    mounted.push(page);
    await later();
    expect(page.container.textContent).toBe('wait');
    arrive('x');
    await later();
    await later();
    expect(page.container.textContent).toBe('here');
    expect(mount).toHaveBeenCalledOnce();
  });
});

describe('a streamed Suspense', () => {
  /** The page after each part, with its scripts run as a browser does. */
  async function stream(jsx: string, delays: Record<string, number>, helpers = ''): Promise<HTMLElement> {
    const scope = {
      ...runtime,
      load: (name: string) => {
        const query = createQuery({
          key: () => `stream-${name}-${jsx}`, suspend: true,
          fn: () => new Promise<string>((resolve) => setTimeout(() => resolve(name.toUpperCase()), delays[name])),
        });
        return () => query.data() ?? '';
      },
    };
    // `document` is the server's until the stream ends.
    const browser = document;
    const page = browser.createElement('div');
    browser.body.append(page);
    const reader = renderToStream(compileApp(jsx, scope, `${helpers}
      function Box(props) { const data = load(props.name); return <section>{data()}{props.children}</section>; }
      function Text(props) { const data = load(props.name); return <>{data()}</>; }
      function Rows(props) { const data = load(props.name); return <><tr><td>{data()}</td></tr><tr><td>two</td></tr></>; }
      function Rect(props) { const data = load(props.name); return <rect data-x={data()} />; }`)).getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      const host = browser.createElement('div');
      host.innerHTML = new TextDecoder().decode(part.value);
      page.append(...host.childNodes);
      for (const script of page.querySelectorAll('script')) {
        if (script.textContent!.includes('replaceWith')) new Function('document', script.textContent!)(browser);
        script.remove();
      }
    }
    return page;
  }

  it.each([['first', 5, 25], ['last', 25, 5], ['together', 5, 5]])(
    'shows one in another that is ready %s', async (_name, inner, outer) => {
      const page = await stream(
        '<main><Suspense fallback={<p>outer</p>}><Box name="a"><Suspense fallback={<p>inner</p>}><Box name="b" /></Suspense><u>u</u></Box></Suspense></main>',
        { a: outer, b: inner },
      );
      expect(page.textContent).toBe('ABu');
      expect(page.querySelectorAll('section section')).toHaveLength(1);
      expect(page.querySelector('template, p')).toBeNull();
    },
  );

  it.each([['first', 5, 25], ['last', 25, 5]])('shows one that is all of another and is ready %s', async (_name, inner, outer) => {
    const page = await stream(
      '<main><Suspense fallback={<p>outer</p>}>{[load("a") && null, <Suspense fallback={<p>inner</p>}><Box name="b" /></Suspense>]}</Suspense></main>',
      { a: outer, b: inner },
    );
    expect(page.textContent).toBe('B');
    expect(page.querySelector('template, p')).toBeNull();
  });

  it.each([['first', 5, 25], ['last', 25, 5]])('keeps rows in a table when it is all of another and is ready %s', async (_name, inner, outer) => {
    const page = await stream(
      '<table><tbody><Suspense fallback={<tr><td>outer</td></tr>}>{[load("a") && null, <Suspense fallback={<tr><td>inner</td></tr>}><Rows name="b" /></Suspense>]}</Suspense></tbody></table>',
      { a: outer, b: inner },
    );
    expect([...page.children].map((el) => el.localName)).toEqual(['table']);
    expect([...page.querySelectorAll('tbody > tr')].map((row) => row.textContent)).toEqual(['B', 'two']);
    expect(page.querySelector('mkt-slot, template')).toBeNull();
  });

  it('skips one that was removed while it loaded', async () => {
    const page = await stream(
      '<main><Gate /><b>b</b></main>',
      { a: 5, b: 15 },
      'function Gate() { const data = load("a"); return <>{data() ? <i>gone</i> : <Suspense fallback={<p>w</p>}><Box name="b" /></Suspense>}</>; }',
    );
    expect(page.querySelector('b')!.textContent).toBe('b');
  });

  it('shows text that is its only child', async () => {
    const page = await stream('<main><Suspense fallback={<i>w</i>}><Text name="a" /></Suspense><b>b</b></main>', { a: 5 });
    expect(page.textContent).toBe('Ab');
  });

  it('draws in an SVG', async () => {
    const page = await stream('<svg><Suspense fallback={<circle />}><Rect name="a" /></Suspense><path /></svg>', { a: 5 });
    const svg = page.querySelector('svg')!;
    expect([...svg.children].map((el) => el.localName)).toEqual(['rect', 'path']);
    expect(svg.firstElementChild!.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });

  it('does not split a paragraph, or leave anything in front of a table', async () => {
    const inParagraph = await stream('<p>x <Suspense fallback={<i>w</i>}><Text name="a" /></Suspense> y</p>', { a: 5 });
    expect(inParagraph.children).toHaveLength(1);
    expect(inParagraph.textContent).toBe('x A y');
    const inTable = await stream(
      '<table><tbody><Suspense fallback={<><tr><td>1</td></tr><tr><td>2</td></tr></>}><Row /></Suspense></tbody></table>'.replace('<Row />', '<tr><td><Text name="a" /></td></tr>'), { a: 5 },
    );
    expect([...inTable.children].map((el) => el.localName)).toEqual(['table']);
    expect(inTable.querySelectorAll('tr')).toHaveLength(1);
    expect(inTable.textContent).toBe('A');
  });
});

it('properties start with the values of a browser on the server', async () => {
  const read = (): unknown[] => {
    const get = (tag: string, name: string) => (document.createElement(tag) as never)[name];
    return [
      get('input', 'type'), get('button', 'type'), get('button', 'tabIndex'), get('div', 'tabIndex'), get('td', 'colSpan'), get('td', 'rowSpan'),
      get('textarea', 'rows'), get('textarea', 'cols'), get('input', 'maxLength'), get('input', 'size'), get('div', 'title'),
    ];
  };
  let onServer: unknown[] = [];
  await renderToString(() => { onServer = read(); return document.createElement('p'); });
  expect(onServer).toEqual(read());
});
