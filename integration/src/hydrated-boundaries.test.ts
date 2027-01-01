/**
 * `ErrorBoundary` and `Suspense` keep the server's nodes for their children
 * when they hydrate, and can still swap them afterwards.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Dynamic, each, ErrorBoundary, hydrate, show, Suspense, switchMatch } from '@mikata/runtime';
import { renderToStream, renderToString } from '@mikata/server';
import { Button, Card as UiCard } from '@mikata/ui';
import { effect, flushSync, signal } from '@mikata/reactivity';
import { createQuery } from '@mikata/store';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');

let mounted: Mounted[] = [];
let [count, setCount] = signal(0);
let [broken, setBroken] = signal(false);

beforeEach(() => {
  [count, setCount] = signal(0);
  [broken, setBroken] = signal(false);
});

afterEach(() => {
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

/** `Risky` throws while it is set up or, if it was fine then, once `broken` is set. */
const helpers = `
  function Risky() {
    effect(() => { if (broken()) throw new Error('boom'); });
    return <u>risky</u>;
  }
  function Bad() { throw new Error('sync'); }
  function BadEffect() { effect(() => { throw new Error('sync'); }); return <u>u</u>; }
  function Card(props) { return <section>{props.children}</section>; }
  function Nothing() { effect(() => { if (broken()) throw new Error('boom'); }); return null; }
  function Pair(props) { return <ErrorBoundary fallback={() => <p>e</p>}>{[props.a, props.b]}</ErrorBoundary>; }
`;

async function mountBoth(jsx: string, moreHelpers = ''): Promise<{ client: Element; hydrated: Element }> {
  const App = compileApp(jsx, {
    ErrorBoundary, Suspense, each, show, effect, count: () => count(), broken: () => broken(),
    hit: () => setCount(count() + 1),
  }, helpers + moreHelpers);
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  mounted.push(client, hydrated);
  document.body.append(client.container, hydrated.container);
  return { client: client.container, hydrated: hydrated.container };
}

const children: [string, string][] = [
  ['two elements', '<b onClick={hit}>{count()}</b><i>2</i>'],
  ['text before an element', 'text <b onClick={hit}>{count()}</b>'],
  ['text after an element', '<b onClick={hit}>{count()}</b> text'],
  ['text around an element', 'a <i>i</i> b <b onClick={hit}>{count()}</b> c'],
  ['text from an expression', '{"a"}{1}<b onClick={hit}>{count()}</b>'],
  ['an expression that is off', '{false}<b onClick={hit}>{count()}</b>'],
  ['a list', '<i>i</i>{[1, 2].map((x) => <b onClick={hit}>{x}{count()}</b>)}'],
  ['only a list', '{[1, 2].map((x) => <b onClick={hit}>{x}{count()}</b>)}'],
  ['a component', '<Risky /><b onClick={hit}>{count()}</b>'],
  ['a fragment', '<><i>i</i>t</><b onClick={hit}>{count()}</b>'],
  ['a nested boundary', '<i>i</i><ErrorBoundary fallback={() => <p>e</p>}><u>u</u><b onClick={hit}>{count()}</b></ErrorBoundary>'],
  ['one element', '<b onClick={hit}>{count()}</b>'],
];

const boundaries: [string, (inner: string) => string][] = [
  ['ErrorBoundary', (c) => `<ErrorBoundary fallback={() => <p>e</p>}>${c}</ErrorBoundary>`],
  ['Suspense', (c) => `<Suspense fallback={() => <p>l</p>}>${c}</Suspense>`],
];

const places: [string, (inner: string) => string][] = [
  ['before a sibling', (c) => `<main>${c}<p>z</p></main>`],
  ['after a sibling', (c) => `<main><p>a</p>${c}</main>`],
  ['at the root', (c) => c],
];

for (const [boundary, wrap] of boundaries) {
  for (const [place, put] of places) {
    it.each(children)(`${boundary} ${place} hydrates %s`, async (_, inner) => {
      const { client, hydrated } = await mountBoth(put(wrap(inner)));
      expect(visible(hydrated)).toBe(visible(client));
      hydrated.querySelector('b')!.click();
      flushSync();
      expect(count()).toBe(1);
      expect(hydrated.querySelector('b')!.textContent).toMatch(/1$/);
      expect(visible(hydrated)).toBe(visible(client));
    });
  }
}

it('keeps the server nodes', async () => {
  const App = compileApp(
    '<main><ErrorBoundary fallback={() => <p>e</p>}>t<b>1</b><i>2</i></ErrorBoundary><p>z</p></main>',
    { ErrorBoundary },
  );
  const { html } = await renderToString(App);
  const container = document.createElement('div');
  container.innerHTML = html;
  const before = [...container.querySelectorAll('*')];
  const dispose = hydrate(App, container);
  expect([...container.querySelectorAll('*')]).toEqual(before);
  expect(container.innerHTML).toBe(html.replace(' data-mkt-boundary="1"', ''));
  dispose();
});

it('places nodes passed in as props', async () => {
  const { client, hydrated } = await mountBoth(
    '<main><Pair a={<b onClick={hit}>{count()}</b>} b={<i>2</i>} /><p>z</p></main>',
  );
  expect(visible(client)).toBe('<main><b>0</b><i>2</i><p>z</p></main>');
  expect(visible(hydrated)).toBe(visible(client));
  hydrated.querySelector('b')!.click();
  flushSync();
  expect(visible(hydrated)).toBe('<main><b>1</b><i>2</i><p>z</p></main>');
});

it.each([
  ['several children', '<Risky /><b onClick={hit}>{count()}</b>'],
  ['text and an element', 'text <Risky />'],
  ['one child left of several', '{false}<Risky />'],
  ['one child', '<Risky />'],
  ['only a list', '{each(() => [1, 2], (x) => <i>{x}<Risky /></i>)}'],
  ['only a static list', '{each(() => [1, 2], (x) => <i>{x}<Risky /></i>, { static: true })}'],
  ['only a static list of one', '{each(() => [1], (x) => <i>{x}<Risky /></i>, { static: true })}'],
  ['a list of one', '{each(() => [1], (x) => <i>{x}<Risky /></i>)}'],
  ['a fragment holding one element', '<><Risky /></>'],
  ['a fragment holding a list', '<>{each(() => [1, 2], (x) => <i>{x}<Risky /></i>)}</>'],
  ['a nested fragment', '<><><Risky /></></>'],
  ['a list that starts empty', '{each(() => [], () => <i />)}<Nothing />'],
  ['a component without output', '<Nothing />'],
])('shows the fallback after hydration and resets: %s', async (_, inner) => {
  const { client, hydrated } = await mountBoth(
    `<main><ErrorBoundary fallback={(err, reset) => <button onClick={reset}>{err.message}</button>}>${inner}</ErrorBoundary><p>z</p></main>`,
  );
  const initial = visible(client);
  expect(visible(hydrated)).toBe(initial);
  for (let round = 0; round < 2; round++) {
    setBroken(true);
    flushSync();
    expect(visible(client)).toBe('<main><button>boom</button><p>z</p></main>');
    expect(visible(hydrated)).toBe(visible(client));
    setBroken(false);
    for (const root of [client, hydrated]) root.querySelector('button')!.click();
    flushSync();
    expect(visible(client)).toBe(initial);
    expect(visible(hydrated)).toBe(initial);
  }
});

it.each([
  ['several children', '<b onClick={hit}>{query.data() ?? "none"}</b><i>{count()}</i>', '<b>data</b><i>0</i>'],
  ['text and an element', 'text <b onClick={hit}>{query.data() ?? "none"}</b>', 'text <b>data</b>'],
  ['only text', '{query.data() ?? "text"}', 'text'],
])('shows the Suspense fallback while a query is pending: %s', async (_, inner, resolved) => {
  let resolve!: (value: string) => void;
  let onServer = true;
  let current!: { data: () => unknown };
  const App = compileApp(
    `<main><Suspense fallback={() => <p>loading</p>}>{setup()}${inner}</Suspense><p>z</p></main>`,
    {
      Suspense, count: () => count(), hit: () => setCount(count() + 1),
      query: { data: () => current.data() },
      setup: () => {
        current = createQuery({
          key: () => 'k',
          fn: () => (onServer ? Promise.resolve('data') : new Promise<string>((r) => { resolve = r; })),
          suspend: true,
        });
        return null;
      },
    },
  );
  const { html } = await renderToString(App);
  onServer = false;
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  mounted.push({ container, dispose: hydrate(App, container) });
  expect(visible(container)).toBe('<main><p>loading</p><p>z</p></main>');

  resolve('data');
  await new Promise((r) => setTimeout(r));
  flushSync();
  expect(visible(container)).toBe(`<main>${resolved}<p>z</p></main>`);
  const button = container.querySelector('b');
  if (button) {
    button.click();
    flushSync();
    expect(count()).toBe(1);
  }
});

/** Fallbacks the server can send, with a button that resets the boundary. */
const fallbacks: [string, string][] = [
  ['an element', '<button onClick={reset}>{err.message}</button>'],
  ['an element with the tag of the child', '<p><button onClick={reset}>{err.message}</button></p>'],
  ['several nodes', '<><p>{err.message}</p><button onClick={reset}>r</button></>'],
  ['text and an element', '<>oh <button onClick={reset}>{err.message}</button></>'],
  ['a component', '<Card><button onClick={reset}>{err.message}</button></Card>'],
  ['a boundary that fails too', '<ErrorBoundary fallback={() => <button onClick={reset}>{err.message}</button>}><Bad /></ErrorBoundary>'],
];

const failing: [string, string][] = [
  ['one component', '<Failing />'],
  ['an element that is claimed first', '<p>q<Failing /></p>'],
  ['a sibling that is claimed first', '<b>1</b><Failing />'],
  ['text first', 'text <Failing />'],
  ['a list', '{each(() => [1, 2], (x) => <p>{x}<Failing /></p>)}'],
  ['a fragment', '<><p>q</p><Failing /></>'],
];

const around: [string, (inner: string) => string][] = [
  ['before a sibling', (c) => `<main>${c}<p>z</p></main>`],
  ['between siblings', (c) => `<main><p>a</p>${c}<p>z</p></main>`],
  ['in a component', (c) => `<Card>text ${c}<p>z</p></Card>`],
  ['in a fragment', (c) => `<main><><p>a</p>${c}<p>z</p></></main>`],
  ['in a branch', (c) => `<main>{show(() => true, () => ${c})}<p>z</p></main>`],
  ['in a list', (c) => `<main>{each(() => [1, 2], () => ${c})}<p>z</p></main>`],
  ['at the root', (c) => c],
];

/** Mounts `jsx` with a `Failing` component that throws until `broken` is unset. */
async function mountFailing(jsx: string, viaEffect: boolean) {
  setBroken(true);
  const failingHelper = viaEffect
    ? `function Failing() { effect(() => { if (broken()) throw new Error('sync'); }); return <u>u</u>; }`
    : `function Failing() { if (broken()) throw new Error('sync'); return <u>u</u>; }`;
  return mountBoth(jsx, failingHelper);
}

async function checkServerFallback(jsx: string, viaEffect: boolean) {
  const { client, hydrated } = await mountFailing(jsx, viaEffect);
  expect(visible(client)).toContain('sync');
  expect(visible(hydrated)).toBe(visible(client));
  // A reset that fails again keeps the fallback, and one that works swaps it.
  for (const fails of [true, false]) {
    setBroken(fails);
    for (const root of [client, hydrated]) {
      for (const button of [...root.querySelectorAll('button')]) button.click();
    }
    flushSync();
    expect(visible(client).includes('sync')).toBe(fails);
    expect(visible(hydrated)).toBe(visible(client));
  }
}

for (const [place, put] of around) {
  describe(`a server-rendered fallback ${place}`, () => {
    it.each(fallbacks)('made of %s', async (_, fallback) => {
      await checkServerFallback(
        put(`<ErrorBoundary fallback={(err, reset) => ${fallback}}><p>q<Failing /></p></ErrorBoundary>`),
        false,
      );
    });
  });
}

for (const [thrown, viaEffect] of [['during setup', false], ['from an effect', true]] as const) {
  it.each(failing)(`hydrates the fallback for %s that throws ${thrown}`, async (_, inner) => {
    for (const [, fallback] of fallbacks) {
      await checkServerFallback(
        `<main><ErrorBoundary fallback={(err, reset) => ${fallback}}>${inner}</ErrorBoundary><p>z</p></main>`,
        viaEffect,
      );
    }
  });
}

it('adopts the nodes of a server-rendered fallback', async () => {
  const App = compileApp(
    `<main><ErrorBoundary fallback={(err) => <p>{err.message}</p>}><p>q<Bad /></p></ErrorBoundary><p>z</p></main>`,
    { ErrorBoundary, effect }, helpers,
  );
  const { html } = await renderToString(App);
  const container = document.createElement('div');
  container.innerHTML = html;
  const before = [...container.querySelectorAll('*')];
  const dispose = hydrate(App, container);
  expect([...container.querySelectorAll('*')]).toEqual(before);
  expect(container.innerHTML).toBe('<main><p>sync</p><p>z</p></main>');
  dispose();
});

it.each([
  ['an element', '<button>{err.message}</button>'],
  ['several nodes', '<><i>1</i><button>{err.message}</button></>'],
  ['text', '<>{err.message}</>'],
])('shows the children when only the server failed: fallback of %s', async (_, fallback) => {
  let onServer = true;
  const App = compileApp(
    `<main><ErrorBoundary fallback={(err) => ${fallback}}><b onClick={hit}>{count()}</b><Bad /></ErrorBoundary><p>z</p></main>`,
    {
      ErrorBoundary, count: () => count(), hit: () => setCount(count() + 1),
      Bad: () => { if (onServer) throw new Error('server'); return document.createElement('u'); },
    },
  );
  const { html } = await renderToString(App);
  expect(html).toContain('server');
  onServer = false;
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  mounted.push({ container, dispose: hydrate(App, container) });
  expect(visible(container)).toBe('<main><b>0</b><u></u><p>z</p></main>');
  container.querySelector('b')!.click();
  flushSync();
  expect(visible(container)).toBe('<main><b>1</b><u></u><p>z</p></main>');
});

it('drops the UI components built before a child throws', async () => {
  setBroken(true);
  const App = compileApp(`<UiCard>
    <ErrorBoundary fallback={(err, reset) => <p onClick={reset}>{err.message}</p>}>
      <Button>ok</Button><p>q<Failing /></p>
    </ErrorBoundary>
    <p>z</p>
  </UiCard>`, {
    ErrorBoundary, UiCard, Button,
    Failing: () => { if (broken()) throw new Error('sync'); return document.createElement('u'); },
  });
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  mounted.push(client, hydrated);
  document.body.append(client.container, hydrated.container);
  const body = ({ container }: Mounted) => visible(container.querySelector('.mkt-card__body')!);
  expect(body(client)).toBe('<p>sync</p><p>z</p>');
  expect(body(hydrated)).toBe(body(client));
  setBroken(false);
  for (const { container } of [client, hydrated]) container.querySelector('p')!.click();
  flushSync();
  expect(body(client)).toMatch(/^<button.*<\/button><p>q<u><\/u><\/p><p>z<\/p>$/);
  expect(body(hydrated)).toBe(body(client));
});

it('tells a failed boundary from a working one before it', async () => {
  const { client, hydrated } = await mountBoth(`<Card>
    <ErrorBoundary fallback={() => <p>e</p>}>{"fine"}</ErrorBoundary>
    <ErrorBoundary fallback={() => <p>e</p>}><Bad /></ErrorBoundary>
    <i>i</i>
  </Card>`);
  expect(visible(client)).toBe('<section>fine<p>e</p><i>i</i></section>');
  expect(visible(hydrated)).toBe(visible(client));
});

it.each([
  ['one element', '<><b onClick={hit}>{count()}</b></>'],
  ['a list', 'each(() => [1, 2], (x) => <b onClick={hit}>{x}{count()}</b>)'],
  ['a static list', 'each(() => [1, 2], (x) => <b onClick={hit}>{x}{count()}</b>, { static: true })'],
  ['nothing', '<>{null}</>'],
  ['several nodes', '<><b onClick={hit}>{count()}</b><i>2</i></>'],
])('show() and each() swap a hydrated branch made of %s', async (_, branch) => {
  const { client, hydrated } = await mountBoth(`<main>
    {show(() => !broken(), () => ${branch}, () => <p>off</p>)}
    {each(() => (broken() ? [2] : [1, 2]), () => ${branch})}
    <Card><i>a</i>{show(() => !broken(), () => ${branch})}<i>z</i></Card>
  </main>`);
  const initial = visible(client);
  expect(visible(hydrated)).toBe(initial);
  for (const off of [true, false]) {
    setBroken(off);
    flushSync();
    if (off) expect(visible(client)).not.toBe(initial);
    expect(visible(hydrated)).toBe(visible(client));
  }
  expect(visible(client)).toBe(initial);
});

it('swaps a hydrated show() branch made of one text', async () => {
  const { client, hydrated } = await mountBoth(
    '<main><i>a</i>{show(() => !broken(), () => <>{"text"}</>, () => <p>off</p>)}<i>z</i></main>',
  );
  for (const [off, middle] of [[false, 'text'], [true, '<p>off</p>'], [false, 'text']] as const) {
    setBroken(off);
    flushSync();
    expect(visible(client)).toBe(`<main><i>a</i>${middle}<i>z</i></main>`);
    expect(visible(hydrated)).toBe(visible(client));
  }
});

it('replaces a kept-alive branch with the fallback after hydration', async () => {
  const { client, hydrated } = await mountBoth(`<main>
    <ErrorBoundary fallback={() => <p>e</p>}>{show(() => true, () => <Risky />, { keepAlive: true })}</ErrorBoundary>
    <p>z</p>
  </main>`);
  expect(hydrated.textContent).toBe('riskyz');
  setBroken(true);
  flushSync();
  expect(visible(client)).toBe('<main><p>e</p><p>z</p></main>');
  expect(visible(hydrated)).toBe(visible(client));
});

/** What the children look like; `Bad*` render on the server and throw in the browser. */
const failingInBrowser: [string, string][] = [
  ['one component', '<BadElement />'],
  ['one component whose effect throws', '<BadEffectLater />'],
  ['an element that is claimed first', '<u>q<BadElement /></u>'],
  ['several children', '<i>1</i><i>2</i><BadElement />'],
  ['several children, the first one throws', '<BadElement /><i>1</i>'],
  ['text first', 'text <BadElement />'],
  ['a component that was empty on the server', '<BadNothing />'],
  ['a component that was text on the server', '<BadText />'],
  ['a component that was an icon on the server', '<BadIcon />'],
  ['an expression that was off on the server', '{false}{badValue()}'],
  ['a fragment', '<><i>1</i><BadElement /></>'],
  ['a list', '{each(() => [1, 2], (x) => <i>{x}<BadElement /></i>)}'],
  ['a branch', '{show(() => true, () => <><i>1</i><BadElement /></>)}'],
  ['an inner boundary', '<ErrorBoundary fallback={(e, r) => <s onClick={r}>{e.message}</s>}><i>1</i><BadElement /></ErrorBoundary>'],
  ['an inner boundary with a sibling', '<ErrorBoundary fallback={(e, r) => <s onClick={r}>{e.message}</s>}><BadElement /></ErrorBoundary><i>1</i>'],
];

/** `S` is a sibling whose node and handler have to survive. */
const besideFailing: [string, (inner: string) => string][] = [
  ['before a sibling', (c) => `<main>${c}<S /></main>`],
  ['after a sibling', (c) => `<main><S />${c}</main>`],
  ['between siblings', (c) => `<main><S />${c}<S /></main>`],
  ['after text', (c) => `<main>text ${c}<S /></main>`],
  ['in a component', (c) => `<Card><S />${c}<S /></Card>`],
  ['in a component after text', (c) => `<Card>text ${c}<S /></Card>`],
  ['in a component after an empty one', (c) => `<Card><Empty />${c}<S /></Card>`],
  ['in a component after an icon', (c) => `<Card><Icon />${c}<S /></Card>`],
  ['in a fragment', (c) => `<main><>${c}<S /></><S /></main>`],
  ['in a fragment after text', (c) => `<main><>text ${c}<S /></><S /></main>`],
  ['in a component that returns a fragment', (c) => `<main><Bare>${c}<S /></Bare><S /></main>`],
  ['first in another boundary', (c) => `<main><ErrorBoundary fallback={() => <p>outer</p>}>${c}<S /></ErrorBoundary><S /></main>`],
  ['alone in another boundary', (c) => `<main><ErrorBoundary fallback={() => <p>outer</p>}>${c}</ErrorBoundary><S /></main>`],
  ['in a branch', (c) => `<main>{show(() => true, () => ${c})}<S /></main>`],
  ['first in a branch', (c) => `<main>{show(() => true, () => <>${c}<S /></>)}<S /></main>`],
  ['in a list', (c) => `<main>{each(() => [1, 2], () => ${c})}<S /></main>`],
  ['next to another boundary', (c) => `<main>${c}${c}<S /></main>`],
  ['at the root', (c) => c],
];

/** Renders on the server with working children, then hydrates with failing ones. */
async function mountFailingInBrowser(jsx: string) {
  let failing = false;
  const fail = () => { if (failing) throw new Error('client'); };
  const svg = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const App = compileApp(jsx, {
    ErrorBoundary, Suspense, each, show, effect, fail, count: () => count(),
    hit: () => setCount(count() + 1),
    badValue: () => { fail(); return null; },
    BadIcon: () => { fail(); return svg(); },
    Icon: svg,
  }, `
    function BadElement() { fail(); return <b>b</b>; }
    function BadEffectLater() { effect(fail); return <b>b</b>; }
    function BadNothing() { fail(); return null; }
    function BadText() { fail(); return <>{"server"}</>; }
    function Empty() { return null; }
    function Card(props) { return <section>{props.children}</section>; }
    function Bare(props) { return <>{props.children}</>; }
    function S() { return <button class="s" onClick={hit}>{count()}</button>; }
  `);
  const { html } = await renderToString(App);
  expect(html).not.toContain('client');
  const hydrated = document.createElement('div');
  hydrated.innerHTML = html;
  const siblings = [...hydrated.querySelectorAll('.s')];
  failing = true;
  const client = mountClient(App);
  mounted.push(client, { container: hydrated, dispose: hydrate(App, hydrated) });
  document.body.append(client.container, hydrated);
  return { client: client.container, hydrated, siblings, setFailing: (value: boolean) => { failing = value; } };
}

for (const [place, put] of besideFailing) {
  describe(`children that throw only in the browser ${place}`, () => {
    it.each(failingInBrowser)('%s', async (_, inner) => {
      const { client, hydrated, siblings, setFailing } = await mountFailingInBrowser(
        put(`<ErrorBoundary fallback={(e, r) => <s onClick={r}>{e.message}</s>}>${inner}</ErrorBoundary>`),
      );
      expect(visible(client)).toContain('client');
      const check = () => {
        expect(visible(hydrated)).toBe(visible(client));
        expect(hydrated.innerHTML).not.toContain('mkt-boundary');
        expect([...hydrated.querySelectorAll('.s')]).toEqual(siblings);
      };
      check();
      siblings.forEach((sibling, i) => {
        (sibling as HTMLElement).click();
        flushSync();
        expect(count()).toBe(i + 1);
        expect(sibling.textContent).toBe(String(i + 1));
      });
      check();
      // A reset that fails again keeps the fallback, and one that works swaps it.
      for (const fails of [true, false]) {
        setFailing(fails);
        for (const root of [client, hydrated]) {
          for (const fallback of [...root.querySelectorAll('s')]) (fallback as HTMLElement).click();
        }
        flushSync();
        expect(visible(client).includes('client')).toBe(fails);
        check();
      }
    });
  });
}

it.each([
  ['an element', '<><p>{e.message}</p></>', '<p>client</p>'],
  ['several nodes', '<><p>{e.message}</p><i>i</i></>', '<p>client</p><i>i</i>'],
  ['text', '<>{e.message}</>', 'client'],
])('builds a fallback of %s when the children throw only in the browser', async (_, fallback, expected) => {
  for (const inner of ['<u>q<BadElement /></u>', '<i>1</i><BadElement />']) {
    const { client, hydrated } = await mountFailingInBrowser(
      `<main><p>a</p><ErrorBoundary fallback={(e) => ${fallback}}>${inner}</ErrorBoundary><p>z</p></main>`,
    );
    expect(visible(client)).toBe(`<main><p>a</p>${expected}<p>z</p></main>`);
    expect(visible(hydrated)).toBe(visible(client));
  }
});

it('keeps the handlers around a boundary made of text', async () => {
  const boundary = '<ErrorBoundary fallback={() => <p>e</p>}>{"fine"}</ErrorBoundary>';
  for (const jsx of [
    `<main>text ${boundary}<b onClick={hit}>{count()}</b></main>`,
    `<Card>text ${boundary}<b onClick={hit}>{count()}</b></Card>`,
    `<main>{show(() => true, () => <>${boundary}<b onClick={hit}>{count()}</b></>)}<p>z</p></main>`,
  ]) {
    setCount(0);
    const { client, hydrated } = await mountBoth(jsx);
    expect(visible(hydrated)).toBe(visible(client));
    expect(hydrated.innerHTML).not.toContain('mkt-boundary');
    hydrated.querySelector('b')!.click();
    flushSync();
    expect(count()).toBe(1);
    expect(visible(hydrated)).toBe(visible(client));
  }
});

it('does not put a slot around text where the page could not show it', async () => {
  let failing = false;
  const text = () => { if (failing) throw new Error('x'); return 'fine'; };
  const boundary = '<ErrorBoundary fallback={() => <>failed</>}>{text()}</ErrorBoundary>';
  const App = compileApp(
    `<main><select><option>${boundary}</option></select><svg><text>${boundary}</text></svg></main>`,
    { ErrorBoundary, text },
  );
  const page = (shown: string) =>
    `<main><select><option>${shown}</option></select><svg><text>${shown}</text></svg></main>`;
  const { html } = await renderToString(App);
  // Only comments mark it, which hydration takes off again.
  expect(html.replace(/<!--.*?-->| data-mkt-slots/g, '')).toBe(page('fine'));
  for (const [fails, shown] of [[false, 'fine'], [true, 'failed']] as const) {
    const container = document.createElement('div');
    container.innerHTML = html;
    failing = fails;
    const dispose = hydrate(App, container);
    expect(container.innerHTML.replace(/<!--.*?-->/g, '')).toBe(page(shown));
    dispose();
  }
});

/** The page after a streamed response, with the swap scripts run. */
async function streamed(app: () => Node): Promise<string> {
  const page = document.createElement('div');
  page.innerHTML = await new Response(renderToStream(app)).text();
  for (const template of [...page.querySelectorAll('template')]) {
    page.querySelector(`#${template.id.replace('_t_', '_s_')}`)!.replaceWith(template.content);
    template.remove();
  }
  for (const script of [...page.querySelectorAll('script')]) script.remove();
  return page.innerHTML;
}

const lateChildren: [string, string][] = [
  ['Suspense', '<Suspense fallback={() => <p>loading</p>}>{setup()}CONTENT</Suspense>'],
  ['show()', '{setup()}{show(() => query.data(), () => <>CONTENT</>, () => <p>loading</p>)}'],
];

for (const [how, wrap] of lateChildren) {
  for (const [sent, toHtml] of [
    ['a string', async (app: () => Node) => (await renderToString(app)).html],
    ['a stream', streamed],
  ] as const) {
    it.each([
      ['one element', '<u>q<Bad /></u>'],
      ['several nodes', '<i>1</i><Bad />'],
      ['nothing', '<Bad />'],
    ])(`replaces children that arrived late through ${how} in ${sent}: %s`, async (_, content) => {
      let onServer = true;
      let query!: { data: () => unknown };
      const App = compileApp(
        `<main><ErrorBoundary fallback={(e) => <p>{e.message}</p>}>${wrap.replace('CONTENT', content)}</ErrorBoundary><b onClick={hit}>{count()}</b></main>`,
        {
          ErrorBoundary, Suspense, show, count: () => count(), hit: () => setCount(count() + 1),
          query: { data: () => query.data() },
          setup: () => {
            if (!onServer) query = { data: () => 'data' };
            else query = createQuery({ key: () => 'late', fn: () => Promise.resolve('data'), suspend: true });
            return null;
          },
          Bad: () => { if (!onServer) throw new Error('client'); return null; },
        },
      );
      const container = document.createElement('div');
      container.innerHTML = await toHtml(App);
      expect(container.innerHTML).not.toContain('loading');
      const sibling = container.querySelector('b')!;
      onServer = false;
      document.body.append(container);
      mounted.push({ container, dispose: hydrate(App, container) });
      expect(visible(container)).toBe('<main><p>client</p><b>0</b></main>');
      expect(container.querySelector('b')).toBe(sibling);
      sibling.click();
      flushSync();
      expect(visible(container)).toBe('<main><p>client</p><b>1</b></main>');
    });
  }
}

/** Every helper that swaps a branch, around a branch made of `inner`. */
const branches: [string, (inner: string) => string][] = [
  ['show()', (c) => `{show(() => !off(), () => <>${c}</>, () => <p>off</p>)}`],
  ['a show() fallback', (c) => `{show(() => off(), () => <p>off</p>, () => <>${c}</>)}`],
  ['a static show()', (c) => `{show(() => !off(), () => <>${c}</>, () => <p>off</p>, { static: true })}`],
  ['switchMatch()', (c) => `{switchMatch(() => (off() ? 'b' : 'a'), { a: () => <>${c}</>, b: () => <p>off</p> })}`],
  ['Dynamic', (c) => `<Dynamic component={off() ? Off : Bare}>${c}</Dynamic>`],
  ['each()', (c) => `{each(() => (off() ? [] : [1]), () => <>${c}</>, () => <p>off</p>)}`],
  ['an each() fallback', (c) => `{each(() => (off() ? [1] : []), () => <p>off</p>, () => <>${c}</>)}`],
  ['Suspense', (c) => `<Suspense fallback={() => <p>l</p>}>${c}</Suspense>`],
  ['ErrorBoundary', (c) => `<ErrorBoundary fallback={() => <p>e</p>}>${c}</ErrorBoundary>`],
];

/** `B` is a button with a handler; `INNER` a branch of several nodes. */
const nestings: [string, string][] = [
  ['first', 'INNER<B />'],
  ['alone', 'INNER'],
  ['last', '<B />INNER'],
  ['twice', 'INNER INNER<B />'],
  ['in a component that returns a fragment', '<Bare>INNER<B /></Bare><B />'],
];

for (const [outer, wrapOuter] of branches) {
  for (const [inner, wrapInner] of branches) {
    it.each(nestings)(`${outer} around ${inner} keeps every handler: %s`, async (_, nesting) => {
      const content = nesting.replaceAll('INNER ', 'INNER').replaceAll('INNER', wrapInner('<B /><i>i</i>'));
      const [off, setOff] = signal(false);
      const App = compileApp(`<main>${wrapOuter(content)}<B /></main>`, {
        ErrorBoundary, Suspense, Dynamic, each, show, switchMatch, off,
        count: () => count(), hit: () => setCount(count() + 1),
      }, `
        function Bare(props) { return <>{props.children}</>; }
        function Off() { return <p>off</p>; }
        function B() { return <b onClick={hit}>{count()}</b>; }
      `);
      const { html } = await renderToString(App);
      const hydrated = document.createElement('div');
      hydrated.innerHTML = html;
      const before = [...hydrated.querySelectorAll('*')];
      const client = mountClient(App);
      mounted.push(client, { container: hydrated, dispose: hydrate(App, hydrated) });
      document.body.append(client.container, hydrated);

      expect(visible(hydrated)).toBe(visible(client.container));
      expect([...hydrated.querySelectorAll('*')]).toEqual(before);
      expect(hydrated.innerHTML).not.toContain('data-mkt-');
      let clicks = 0;
      for (const button of hydrated.querySelectorAll('b')) {
        button.click();
        flushSync();
        expect(count()).toBe(++clicks);
      }
      for (const value of [true, false]) {
        setOff(value);
        flushSync();
        expect(visible(hydrated)).toBe(visible(client.container));
      }
    });
  }
}

it('marks a branch slot only when it starts with another slot', async () => {
  const inner = '{show(() => true, () => <><i>1</i><i>2</i></>)}';
  const html = async (jsx: string) => (await renderToString(compileApp(jsx, { show }))).html;
  const slot = '<mkt-slot style="display:contents"';
  expect(await html(`<main>${inner}<p>z</p></main>`)).toBe(`<main>${slot}><i>1</i><i>2</i></mkt-slot><p>z</p></main>`);
  expect(await html(`<main>{show(() => true, () => <>${inner}<b>b</b></>)}<p>z</p></main>`)).toBe(
    `<main>${slot} data-mkt-branch="1">${slot}><i>1</i><i>2</i></mkt-slot><b>b</b></mkt-slot><p>z</p></main>`,
  );
});

it.each([
  ['show()', '{show(() => query.data(), () => <>CONTENT</>, () => <>LOADING</>)}'],
  ['a static show()', '{show(() => query.data(), () => <>CONTENT</>, () => <>LOADING</>, { static: true })}'],
  ['Suspense', '<Suspense fallback={() => <>LOADING</>}>CONTENT</Suspense>'],
])('keeps handlers in a branch that arrived late through %s', async (_, late) => {
  const several = '{show(() => true, () => <><i>1</i><B /></>)}';
  let onServer = true;
  let query!: { data: () => unknown };
  const App = compileApp(
    `<main>{setup()}{show(() => true, () => <>${late.replace('CONTENT', `${several}<B />`).replace('LOADING', `${several}<p>loading</p>`)}<B /></>)}<B /></main>`,
    {
      Suspense, show, count: () => count(), hit: () => setCount(count() + 1),
      query: { data: () => query.data() },
      setup: () => {
        if (!onServer) query = { data: () => 'data' };
        else query = createQuery({ key: () => 'late', fn: () => Promise.resolve('data'), suspend: true });
        return null;
      },
    },
    'function B() { return <b onClick={hit}>{count()}</b>; }',
  );
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  expect(container.innerHTML).not.toContain('loading');
  onServer = false;
  document.body.append(container);
  mounted.push({ container, dispose: hydrate(App, container) });
  expect(container.innerHTML).not.toContain('data-mkt-');
  const buttons = [...container.querySelectorAll('b')];
  expect(buttons).toHaveLength(4);
  buttons.forEach((button, i) => {
    button.click();
    flushSync();
    expect(count()).toBe(i + 1);
  });
});

/** Content that has no element of its own to claim on the server. */
const unclaimed: [string, string][] = [
  ['text', 'text '],
  ['text from a literal', '{"a"}{1}'],
  ['text from an expression', '{word}'],
  ['text next to other text', 'text {word}{[word, 2]}'],
  ['an empty component', '<Empty />'],
  ['a component made of text', '<Word />'],
  ['an icon', '<Icon />'],
  ['an icon from an expression', '{icon()}'],
  ['all of them', 'text {word}<Empty /><Word /><Icon />{null}{false}'],
];

const containers: [string, (inner: string) => string][] = [
  ['a component', (c) => `<Card>${c}</Card>`],
  ['a fragment', (c) => `<main><>${c}</><B /></main>`],
  ['a component that returns a fragment', (c) => `<main><Bare>${c}</Bare><B /></main>`],
  ['a branch', (c) => `<main>{show(() => true, () => <>${c}</>)}<B /></main>`],
];

for (const [container, put] of containers) {
  for (const [branch, wrap] of branches) {
    it.each(unclaimed)(`${branch} in ${container} keeps its handlers after %s`, async (_, before) => {
      const [off, setOff] = signal(false);
      const icon = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const App = compileApp(put(`${before}${wrap('<B /><i>i</i>')}${before}<B />`), {
        ErrorBoundary, Suspense, Dynamic, each, show, switchMatch, off, icon, Icon: icon, word: 'word',
        count: () => count(), hit: () => setCount(count() + 1),
      }, `
        function Card(props) { return <section>{props.children}</section>; }
        function Bare(props) { return <>{props.children}</>; }
        function Off() { return <p>off</p>; }
        function Empty() { return null; }
        function Word() { return <>{word}</>; }
        function B() { return <b onClick={hit}>{count()}</b>; }
      `);
      const { html } = await renderToString(App);
      const hydrated = document.createElement('div');
      hydrated.innerHTML = html;
      const elements = () => [...hydrated.querySelectorAll('*:not(svg)')];
      const serverElements = elements();
      const client = mountClient(App);
      mounted.push(client, { container: hydrated, dispose: hydrate(App, hydrated) });
      document.body.append(client.container, hydrated);

      expect(visible(hydrated)).toBe(visible(client.container));
      expect(elements()).toEqual(serverElements);
      hydrated.querySelector('i')!.click();
      expect(count()).toBe(0);
      let clicks = 0;
      for (const button of hydrated.querySelectorAll('b')) {
        button.click();
        flushSync();
        expect(count()).toBe(++clicks);
      }
      for (const value of [true, false]) {
        setOff(value);
        flushSync();
        expect(visible(hydrated)).toBe(visible(client.container));
      }
    });
  }
}

it('passes the hydration check of renderToString when the browser merges text', async () => {
  const App = compileApp(
    '<Card>text {word}{show(() => true, () => <><i>1</i><b>2</b></>)}</Card>',
    { show, word: 'word' }, 'function Card(props) { return <section>{props.children}</section>; }',
  );
  const { html } = await renderToString(App, { verifyHydration: true });
  expect(visible(Object.assign(document.createElement('div'), { innerHTML: html })))
    .toBe('<section>text word<i>1</i><b>2</b></section>');
});

it('swaps the text around a branch in children that change', async () => {
  const { client, hydrated } = await mountBoth(
    '<main>{() => broken() ? <p>off</p> : <>text {show(() => true, () => <><i>1</i><b onClick={hit}>{count()}</b></>)} more</>}<p>z</p></main>',
  );
  const initial = visible(client);
  for (const off of [false, true, false]) {
    setBroken(off);
    flushSync();
    expect(visible(client)).toBe(off ? '<main><p>off</p><p>z</p></main>' : initial);
    expect(visible(hydrated)).toBe(visible(client));
  }
});
