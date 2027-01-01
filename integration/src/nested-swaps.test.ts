/**
 * Control flow keeps the root of what it rendered, to swap, move or remove it
 * later. When something nested swaps that same root, the outer one has to
 * follow. Every combination runs on the client and after hydration.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Dynamic, each, ErrorBoundary, isSSR, lazy, portal, show, Suspense, SUSPENSE_CONTEXT_KEY,
  switchMatch, transition, transitionGroup, type SuspenseBoundary,
} from '@mikata/runtime';
import { effect, flushSync, getCurrentScope, signal, type ReadSignal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');

let mounted: Mounted[] = [];
let [swapped, setSwapped] = signal(false);
let [on, setOn] = signal(true);
let [items, setItems] = signal<number[]>([1, 2, 3]);
let [loading, setLoading] = signal(true);

beforeEach(() => {
  [swapped, setSwapped] = signal(false);
  [on, setOn] = signal(true);
  [items, setItems] = signal([1, 2, 3]);
  [loading, setLoading] = signal(true);
});

afterEach(() => {
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

/** Registers with the nearest `Suspense`, as a query does. The server has the data already. */
function suspendOn(isLoading: ReadSignal<boolean>): void {
  if (isSSR()) return;
  let scope = getCurrentScope();
  while (scope && !scope.getContext(SUSPENSE_CONTEXT_KEY)) scope = scope.parent;
  (scope!.getContext(SUSPENSE_CONTEXT_KEY) as SuspenseBoundary).register(isLoading);
}

const helpers = `
  function Risky() {
    effect(() => { if (swapped()) throw new Error('boom'); });
    return <u>a</u>;
  }
  function Query(props) { suspendOn(props.loading); return <p>b</p>; }
  function A() { return <u>a</u>; }
  function B() { return <p>b</p>; }
  function Off() { return <s>off</s>; }
`;

async function mountBoth(jsx: string, moreHelpers = ''): Promise<Element[]> {
  const App = compileApp(jsx, {
    Dynamic, each, ErrorBoundary, lazy, portal, show, Suspense, switchMatch, transition, transitionGroup,
    effect, suspendOn,
    swapped: () => swapped(), on: () => on(), items: () => items(), loading: () => loading(),
    notSwapped: () => !swapped(),
  }, helpers + moreHelpers);
  const both = [mountClient(App), await mountHydrated(App)];
  mounted.push(...both);
  return both.map(({ container }) => {
    document.body.append(container);
    return container;
  });
}

/** Run `change`, flush, and expect the same content on the client and after hydration. */
function expectAfter(roots: Element[], change: () => void, expected: string): void {
  change();
  flushSync();
  const [client, hydrated] = roots.map(visible);
  expect({ client, hydrated }).toEqual({ client: expected, hydrated: expected });
}

const A = '<u>a</u>';
const B = '<p>b</p>';

/** Show `A`, and swap it for `B` once `swapped` is set. */
const inner: [string, string][] = [
  ['ErrorBoundary', '<ErrorBoundary fallback={() => <p>b</p>}><Risky /></ErrorBoundary>'],
  ['Suspense', '<Suspense fallback={() => <u>a</u>}><Query loading={notSwapped} /></Suspense>'],
  ['show()', 'show(() => swapped(), () => <p>b</p>, () => <u>a</u>)'],
  ['show() of several nodes', 'show(() => swapped(), () => <><p>b</p>{""}</>, () => <><u>a</u>{""}</>)'],
  ['switchMatch()', 'switchMatch(() => swapped() ? "b" : "a", { a: () => <u>a</u>, b: () => <p>b</p> })'],
  ['Dynamic', '<Dynamic component={swapped() ? B : A} />'],
  ['transition()', 'transition(() => swapped(), () => <p>b</p>, () => <u>a</u>)'],
  ['show() in an ErrorBoundary',
    '<ErrorBoundary fallback={() => <i>e</i>}>{show(() => swapped(), () => <p>b</p>, () => <u>a</u>)}</ErrorBoundary>'],
  ['ErrorBoundary in show() in Dynamic', '<Dynamic component={Deep} />'],
];

const deep = `
  function Deep() {
    return show(() => true, () => <ErrorBoundary fallback={() => <p>b</p>}><Risky /></ErrorBoundary>);
  }
`;

/** Show the inner content while `on`, and `<s>off</s>` otherwise. */
const outer: [string, string][] = [
  ['show()', '{show(() => on(), () => <Inner />, () => <s>off</s>)}'],
  ['static show()', '{show(() => on(), () => <Inner />, () => <s>off</s>, { static: true })}'],
  ['the fallback of show()', '{show(() => !on(), () => <s>off</s>, () => <Inner />)}'],
  ['switchMatch()', '{switchMatch(() => on() ? "on" : "off", { on: () => <Inner />, off: () => <s>off</s> })}'],
  ['Dynamic', '<Dynamic component={on() ? Inner : Off} />'],
  ['ErrorBoundary', '<ErrorBoundary fallback={(_, reset) => <s ref={() => { resets.push(reset); }}>off</s>}><Failing /></ErrorBoundary>'],
  ['a dynamic child', '{pick()}'],
  ['the fallback of each()', '{each(() => on() ? [] : [1], () => <s>off</s>, () => <Inner />)}'],
  ['show() in show()', '{show(() => true, () => show(() => on(), () => <Inner />, () => <s>off</s>))}'],
  ['transition()', '{transition(() => on(), () => <Inner />, () => <s>off</s>)}'],
];

const outerHelpers = (jsx: string) => `${deep}
  const resets = [];
  function Inner() { return ${jsx}; }
  function Failing() {
    effect(() => { if (!on()) throw new Error('off'); });
    return <Inner />;
  }
  function pick() { return on() ? <Inner /> : <s>off</s>; }
  effect(() => { if (on()) for (const reset of resets.splice(0)) reset(); });
`;

const page = (content: string) => `<main><h1>x</h1>${content}<h2>z</h2></main>`;

for (const [name, jsx] of outer) {
  describe(`${name} around`, () => {
    it.each(inner)('%s', async (_, innerJsx) => {
      const roots = await mountBoth(page(jsx), outerHelpers(innerJsx));
      const [a, b, off] = [A, B, '<s>off</s>'].map(page);
      expectAfter(roots, () => {}, a);
      expectAfter(roots, () => setSwapped(true), b);
      expectAfter(roots, () => setOn(false), off);
      expectAfter(roots, () => setSwapped(false), off);
      expectAfter(roots, () => setOn(true), a);
      expectAfter(roots, () => setSwapped(true), b);
      expectAfter(roots, () => setOn(false), off);
    });
  });
}

describe('rows', () => {
  const lists: [string, string][] = [
    ['each()', '{each(() => items(), (x) => <Row x={x} />)}'],
    ['each() with an index', '{each(() => items(), (x, i) => <Row x={x} i={i()} />)}'],
    ['transitionGroup()', '{transitionGroup(() => items(), (x) => <Row x={x} />)}'],
    ['transitionGroup() with an index', '{transitionGroup(() => items(), (x, i) => <Row x={x} i={i()} />)}'],
  ];
  const rows: [string, string][] = [
    ['ErrorBoundary', '<ErrorBoundary fallback={() => <b>{props.x}</b>}><Item x={props.x} /></ErrorBoundary>'],
    ['Suspense',
      '<Suspense fallback={() => <u>{props.x}</u>}><Loaded x={props.x} loading={() => !flipped(props.x)} /></Suspense>'],
    ['show()', 'show(() => flipped(props.x), () => <b>{props.x}</b>, () => <u>{props.x}</u>)'],
    ['switchMatch()',
      'switchMatch(() => flipped(props.x) ? 1 : 0, { 0: () => <u>{props.x}</u>, 1: () => <b>{props.x}</b> })'],
    ['show() in ErrorBoundary',
      '<ErrorBoundary fallback={() => <i>e</i>}>{show(() => flipped(props.x), () => <b>{props.x}</b>, () => <u>{props.x}</u>)}</ErrorBoundary>'],
  ];
  const helpersFor = (row: string) => `
    const flipped = (x) => swapped() && x % 2 === 1;
    function Item(props) {
      effect(() => { if (flipped(props.x)) throw new Error('boom'); });
      return <u>{props.x}</u>;
    }
    function Loaded(props) { suspendOn(props.loading); return <b>{props.x}</b>; }
    function Row(props) { return ${row}; }
  `;
  /** Every odd row has swapped its root. */
  const list = (values: number[]) =>
    page(values.map((x) => (x % 2 ? `<b>${x}</b>` : `<u>${x}</u>`)).join(''));

  for (const [listName, jsx] of lists) {
    it.each(rows)(`${listName} moves, adds and removes %s`, async (_, row) => {
      const roots = await mountBoth(page(jsx), helpersFor(row));
      expectAfter(roots, () => {}, page('<u>1</u><u>2</u><u>3</u>'));
      expectAfter(roots, () => setSwapped(true), list([1, 2, 3]));
      for (const next of [
        [3, 2, 1], // moved
        [3, 2, 5, 1], // added before a swapped row
        [2, 5, 1, 3], // moved and shuffled
        [2, 1, 3], // removed
        [2, 1, 3, 7], // appended
        [9, 2, 1, 3, 7], // prepended
        [9, 11, 2, 13, 7], // some replaced
        [21, 23], // all replaced
        [], // cleared
        [1, 2, 3],
        [3],
        [],
      ]) {
        expectAfter(roots, () => setItems(next), list(next));
      }
    });
  }

  it('each() reuses the swapped nodes', async () => {
    const roots = await mountBoth(page(lists[0][1]), helpersFor(rows[0][1]));
    expectAfter(roots, () => setSwapped(true), list([1, 2, 3]));
    const before = roots.map((root) => [...root.querySelectorAll('b, u')]);
    expectAfter(roots, () => setItems([3, 1, 2]), list([3, 1, 2]));
    expect(roots.map((root) => [...root.querySelectorAll('b, u')]))
      .toEqual(before.map(([one, two, three]) => [three, one, two]));
  });
});

describe('a Suspense that is still pending', () => {
  const states = [
    'show(() => swapped(), () => <p>b</p>, () => <u>a</u>)',
    '<ErrorBoundary fallback={() => <p>b</p>}><Risky /></ErrorBoundary>',
  ];
  const suspense = `<Suspense fallback={() => <i>wait</i>}><Wait /></Suspense>`;

  it.each(states)('shows the children as they are when it is ready: %s', async (jsx) => {
    const roots = await mountBoth(page(suspense), `function Wait() { suspendOn(loading); return ${jsx}; }`);
    expectAfter(roots, () => {}, page('<i>wait</i>'));
    expectAfter(roots, () => setSwapped(true), page('<i>wait</i>'));
    expectAfter(roots, () => setLoading(false), page(B));
  });

  it.each(states)('replaces a fallback that has swapped its root: %s', async (jsx) => {
    const roots = await mountBoth(
      page('<Suspense fallback={() => <Fallback />}><Wait /></Suspense>'),
      `function Fallback() { return ${jsx}; } function Wait() { suspendOn(loading); return <i>done</i>; }`,
    );
    expectAfter(roots, () => {}, page(A));
    expectAfter(roots, () => setSwapped(true), page(B));
    expectAfter(roots, () => setLoading(false), page('<i>done</i>'));
  });

  it('shows a nested Suspense that was ready first', async () => {
    const roots = await mountBoth(
      page('<Suspense fallback={() => <i>outer</i>}><Wait /></Suspense>'),
      `function Wait() {
        suspendOn(loading);
        return <Suspense fallback={() => <u>inner</u>}><Query loading={notSwapped} /></Suspense>;
      }`,
    );
    expectAfter(roots, () => {}, page('<i>outer</i>'));
    expectAfter(roots, () => setSwapped(true), page('<i>outer</i>'));
    expectAfter(roots, () => setLoading(false), page(B));
  });
});

describe('a dynamic child', () => {
  it('keeps its place next to siblings that swap', async () => {
    const roots = await mountBoth(
      '<main>{pick()}{show(() => swapped(), () => <p>b</p>, () => <u>a</u>)}{other()}<h2>z</h2></main>',
      `function pick() { return on() ? <i>on</i> : <s>off</s>; }
       function other() { return swapped() ? <b>1</b> : <b>0</b>; }`,
    );
    const html = (first: string, rest: string) => `<main>${first}${rest}<h2>z</h2></main>`;
    expectAfter(roots, () => {}, html('<i>on</i>', '<u>a</u><b>0</b>'));
    expectAfter(roots, () => setSwapped(true), html('<i>on</i>', '<p>b</p><b>1</b>'));
    expectAfter(roots, () => setOn(false), html('<s>off</s>', '<p>b</p><b>1</b>'));
    expectAfter(roots, () => setSwapped(false), html('<s>off</s>', '<u>a</u><b>0</b>'));
    expectAfter(roots, () => setOn(true), html('<i>on</i>', '<u>a</u><b>0</b>'));
  });

  it('comes back in its place after it was empty', async () => {
    const roots = await mountBoth(
      '<main>{pick()}{other()}<h2>z</h2></main>',
      `function pick() { return on() ? <i>on</i> : null; }
       function other() { return swapped() ? <b>1</b> : <b>0</b>; }`,
    );
    const html = (content: string) => `<main>${content}<h2>z</h2></main>`;
    expectAfter(roots, () => {}, html('<i>on</i><b>0</b>'));
    expectAfter(roots, () => setOn(false), html('<b>0</b>'));
    expectAfter(roots, () => setSwapped(true), html('<b>1</b>'));
    expectAfter(roots, () => setOn(true), html('<i>on</i><b>1</b>'));
  });

  it('of several nodes removes the ones that swapped', async () => {
    const roots = await mountBoth(
      '<main><h1>x</h1>{pick()}</main>',
      `function pick() {
        return on() ? [<i>i</i>, show(() => swapped(), () => <p>b</p>, () => <u>a</u>)] : <s>off</s>;
      }`,
    );
    const html = (content: string) => `<main><h1>x</h1>${content}</main>`;
    expectAfter(roots, () => {}, html(`<i>i</i>${A}`));
    expectAfter(roots, () => setSwapped(true), html(`<i>i</i>${B}`));
    expectAfter(roots, () => setOn(false), html('<s>off</s>'));
  });
});

describe('an animated transition()', () => {
  const animated = (mode: string) => `function Fade() {
    return transition(
      () => swapped(),
      () => show(() => loading(), () => <p>b</p>, () => <b>b2</b>),
      () => show(() => loading(), () => <u>a</u>, () => <i>a2</i>),
      { onLeave: (_, done) => { leaving.push(done); }, onEnter: (_, done) => done()${mode} },
    );
  }`;
  const settle = () => new Promise((r) => setTimeout(r));
  const modes = [['together', ''], ['out-in', ", mode: 'out-in'"], ['in-out', ", mode: 'in-out'"]];
  let leaving: (() => void)[] = [];

  async function mountFade(mode: string): Promise<Element> {
    leaving = [];
    const App = compileApp(page('{show(() => on(), () => <Fade />, () => <s>off</s>)}'), {
      show, transition, leaving, swapped: () => swapped(), on: () => on(), loading: () => loading(),
    }, animated(mode));
    const client = mountClient(App);
    mounted.push(client);
    document.body.append(client.container);
    setSwapped(true);
    flushSync();
    await settle();
    expect(leaving).toHaveLength(1);
    return client.container;
  }
  const content = (root: Element) => visible(root).replace(/ class="[^"]*"/g, '');

  it.each(modes)('is removed from around it, %s', async (_, mode) => {
    const root = await mountFade(mode);
    leaving[0]!();
    await settle();
    expect(content(root)).toBe(page(B));
    setOn(false);
    flushSync();
    expect(content(root)).toBe(page('<s>off</s>'));
  });

  it.each(modes)('is removed from around it while it runs, %s', async (_, mode) => {
    const root = await mountFade(mode);
    setOn(false);
    flushSync();
    leaving[0]!();
    await settle();
    expect(content(root)).toBe(page('<s>off</s>'));
  });

  it.each(modes)('follows nodes that swap while it runs, %s', async (_, mode) => {
    const root = await mountFade(mode);
    setLoading(false);
    flushSync();
    leaving[0]!();
    await settle();
    expect(content(root)).toBe(page('<b>b2</b>'));
  });
});

describe('helpers that render on their own', () => {
  it('portal() removes content that has swapped its root', async () => {
    const target = document.createElement('div');
    const App = () => portal(
      () => show(() => swapped(), () => document.createTextNode('b'), () => document.createTextNode('a')),
      target,
    );
    const client = mountClient(App);
    expect(target.textContent).toBe('a');
    setSwapped(true);
    flushSync();
    expect(target.textContent).toBe('b');
    client.dispose();
    expect(target.textContent).toBe('');
  });

  it('lazy() removes a fallback that has swapped its root', async () => {
    let resolve!: (module: { default: () => Node }) => void;
    const Page = lazy(() => new Promise<{ default: () => Node }>((r) => { resolve = r; }), {
      fallback: () => show(() => swapped(), () => document.createTextNode('b'), () => document.createTextNode('a')),
    });
    const client = mountClient(() => Page({}));
    mounted.push(client);
    setSwapped(true);
    flushSync();
    expect(client.container.textContent).toBe('b');
    resolve({ default: () => document.createTextNode('page') });
    await new Promise((r) => setTimeout(r));
    expect(client.container.textContent).toBe('page');
  });
});

describe('nodes that are used again', () => {
  const element = (tag: string) => document.createElement(tag);

  it('show() swaps back and forth between the same nodes', () => {
    const [a, b, off] = [element('a'), element('b'), element('s')];
    const App = () => show(() => on(), () => show(() => swapped(), () => b, () => a), () => off);
    const client = mountClient(App);
    mounted.push(client);
    const expectChild = (node: Node) => {
      flushSync();
      expect([...client.container.childNodes]).toEqual([node]);
    };
    for (let i = 0; i < 3; i++) {
      expectChild(a);
      setSwapped(true);
      expectChild(b);
      setOn(false);
      expectChild(off);
      setSwapped(false);
      setOn(true);
      expectChild(a);
    }
  });

  it('a node that moved to another branch no longer counts for the first one', () => {
    const [a, b, c, off] = [element('a'), element('b'), element('i'), element('s')];
    const main = element('main');
    const [second, setSecond] = signal(false);
    const client = mountClient(() => {
      main.append(
        show(() => on(), () => show(() => swapped(), () => b, () => a), () => off),
        show(second, () => a, () => c),
      );
      return main;
    });
    mounted.push(client);
    const expectChildren = (...nodes: Node[]) => {
      flushSync();
      expect([...main.childNodes]).toEqual(nodes);
    };
    expectChildren(a, c);
    setSwapped(true);
    expectChildren(b, c);
    setSecond(true);
    expectChildren(b, a);
    setOn(false);
    expectChildren(off, a);
    setSecond(false);
    expectChildren(off, c);
  });

  it('an inner swap leaves the outer branch alone once that shows something else', () => {
    // The inner show() belongs to the component, not to the branch it is shown in.
    const [a, b, off] = [element('a'), element('b'), element('s')];
    const client = mountClient(() => {
      const content = show(() => swapped(), () => b, () => a);
      return show(() => on(), () => content, () => off);
    });
    mounted.push(client);
    const expectChild = (node: Node) => {
      flushSync();
      expect([...client.container.childNodes]).toEqual([node]);
    };
    expectChild(a);
    setOn(false);
    expectChild(off);
    setSwapped(true);
    expectChild(off);
    setSwapped(false);
    setOn(true);
    expectChild(a);
    setSwapped(true);
    expectChild(b);
    setOn(false);
    expectChild(off);
  });
});
