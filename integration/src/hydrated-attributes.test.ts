/** Elements whose fixed attributes differ between the server's render and hydration get those of the client. */
import { afterEach, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { Stack } from '@mikata/ui';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
});

/** The elements of `root` with their attributes in order of name, and their text. */
const describeAll = (root: Element): string[] => [...root.querySelectorAll('*')]
  .filter((el) => !el.localName.startsWith('mkt-'))
  .map((el) => `${el.localName} ${[...el.attributes].map((a) => `${a.name}=${a.value}`).sort().join(' ')}|${el.textContent}`);

async function hydrated(jsx: string, scope: Record<string, unknown>, change: () => void, edit?: (page: Element) => void) {
  const App = compileApp(jsx, { ...runtime, Stack, ...scope });
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  edit?.(container);
  const before = [...container.querySelectorAll('*')];
  change();
  const client = mountClient(App);
  mounted.push(client, { container, dispose: runtime.hydrate(App, container) });
  return { container, client: client.container, before };
}

const contents: string[] = [
  '{n() % 2 ? <p class="a">t</p> : <p class="b">t</p>}',
  '{n() % 2 ? <p class="a">t</p> : <p>t</p>}',
  '{n() % 2 ? <button disabled>t</button> : <button>t</button>}',
  '{n() % 2 ? <button disabled type="submit">t</button> : <button aria-label="b" hidden>t</button>}',
  '{n() % 2 ? <p style="color: red">t</p> : <p style="margin: 0px">t</p>}',
  '{n() % 2 ? <p><i title="a">i</i><b>{n()}</b></p> : <p id="b"><i>i</i><b class="b">{n()}</b></p>}',
  '{n() % 2 ? <p class={"d" + n()}>t</p> : <p title={"d" + n()}>t</p>}',
  '{n() % 2 ? <p class={"d" + n()}>t</p> : <p class="b">t</p>}',
  '{n() % 2 ? <p style={{ color: "red" }}>t</p> : <p>t</p>}',
  '{n() % 2 ? <p class="a" {...spread()}>t</p> : <p class="b" title="x" {...spread()}>t</p>}',
  '{n() % 2 ? <p {...spread()}>t</p> : <p class="b">t</p>}',
  '<p class="a" {...spread()}>t</p>',
  '<label htmlFor="a" tabIndex={n()} {...spread()}>t</label>',
  '{n() % 2 ? <input value="1" type="number" /> : <input value="2" />}',
  '{n() % 2 ? <a href="/a">t</a> : <a href="/b" target="_blank">t</a>}',
  '{n() % 2 ? <svg viewBox="0 0 1 1"><path d="M0 0" strokeWidth="1" /></svg> : <svg viewBox="0 0 2 2"><path d="M1 1" /></svg>}',
  '{n() % 2 ? <svg><use xlinkHref="#a" /></svg> : <svg><use xlinkHref="#b" /></svg>}',
  '{show(() => n() % 2, () => <p class="a">{n()}</p>, () => <p class="b">{n()}</p>)}',
  '{each(() => [0, 1].slice(0, n()), (x) => n() % 2 ? <p class="a">{x}</p> : <p class="b">{x}</p>)}',
  '<Stack>{n() % 2 ? <p class="a">t</p> : <p class="b">t</p>}<b>b</b></Stack>',
];

it.each(contents)('%s', async (content) => {
  for (const server of [0, 1, 2]) {
    for (const first of [0, 1, 2]) {
      const [n, setN] = signal(server);
      const spread = () => (n() % 2 ? { class: 's', 'data-s': '1' } : { title: 's', ...(n() ? { disabled: true } : {}) });
      const { container, client } = await hydrated(`<div>${content}<i>z</i></div>`, { n, spread }, () => setN(first));
      for (const count of [first, 1, 2, 0]) {
        setN(count);
        flushSync();
        expect(describeAll(container), `${server} on the server, ${first} at first, now ${count}`).toEqual(describeAll(client));
      }
    }
  }
});

it('keeps the elements, and what the user typed into them', async () => {
  const [n, setN] = signal(0);
  const { container, before } = await hydrated(
    '<form>{n() ? <input class="a" name="x" /> : <input class="b" name="x" />}</form>', { n }, () => setN(1),
    (page) => { page.querySelector('input')!.value = 'typed'; },
  );
  const input = container.querySelector('input')!;
  expect(before).toContain(input);
  expect(input.className).toBe('a');
  expect(input.value).toBe('typed');
});

it('leaves alone what matches, and what the user opened', async () => {
  const changes: MutationRecord[] = [];
  const observer = new MutationObserver((records) => changes.push(...records));
  const props = { class: 'x', title: 'y', 'data-z': 'z' };
  const { container } = await hydrated(
    `<main class="m" style="color: red; margin: 0px">
      <p class={c()} tabIndex={1} title="t" {...props}>t</p>
      <details><summary>s</summary>d</details><details open><summary>s</summary>d</details>
      <input checked disabled value="v" readOnly maxLength="3" />
      <svg viewBox="0 0 1 1"><path d="M0 0" strokeWidth={w()} /></svg>
    </main>`,
    { c: () => 'c', w: () => 2, props }, () => {},
    (page) => {
      const [closed, open] = page.querySelectorAll('details');
      closed!.open = true;
      open!.open = false;
      observer.observe(page, { subtree: true, attributes: true, attributeOldValue: true });
    },
  );
  changes.push(...observer.takeRecords());
  observer.disconnect();
  expect([...container.querySelectorAll('details')].map((el) => el.open)).toEqual([true, false]);
  // The setters may write the same value again, but nothing may go away in between.
  expect(changes.filter((change) => change.oldValue === null).map((change) => change.attributeName)).toEqual([]);
});

it('sets the attributes that a ref adds after those of the template', async () => {
  const [n, setN] = signal(0);
  const mark = (el: Element) => {
    el.setAttribute('data-r', String(n()));
    el.setAttribute('title', `r${n()}`);
  };
  const { container, client } = await hydrated('<p class="a" title="t" ref={mark}>t</p>', { n, mark }, () => setN(1));
  expect(describeAll(container)).toEqual(describeAll(client));
});

it('keeps what a script or an extension added before hydration', async () => {
  const added = (page: Element) => {
    for (const el of page.querySelectorAll('*')) {
      el.classList.add('dark');
      el.setAttribute('data-added', '1');
      el.setAttribute('contenteditable', 'true');
    }
  };
  for (const jsx of [
    '<main class="m"><p class="a">t</p><b title="t">{n()}</b></main>',
    '<main class="m">{n() ? null : <p class="a b"><i>i</i></p>}</main>',
    '<main class="m">{show(() => !n(), () => <p id="a">t</p>)}{each(() => [1], () => <i class="x">i</i>)}</main>',
    '<main><p>t</p></main>',
  ]) {
    const { container, client } = await hydrated(jsx, { n: signal(0)[0] }, () => {}, added);
    for (const el of container.querySelectorAll('*')) {
      expect(el.classList.contains('dark'), jsx).toBe(true);
      expect(el.getAttribute('data-added')).toBe('1');
      expect(el.getAttribute('contenteditable')).toBe('true');
      el.classList.remove('dark');
      if (!el.classList.length) el.removeAttribute('class');
      el.removeAttribute('data-added');
      el.removeAttribute('contenteditable');
    }
    expect(describeAll(container)).toEqual(describeAll(client));
  }
});

it('keeps added data attributes on an element without attributes of its own', async () => {
  const { container } = await hydrated('<main class="m">{n() ? null : <p>t</p>}</main>', { n: signal(0)[0] }, () => {},
    (page) => page.querySelector('p')!.setAttribute('data-added', '1'));
  expect(container.querySelector('p')!.getAttribute('data-added')).toBe('1');
});
