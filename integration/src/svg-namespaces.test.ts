/**
 * SVG elements that are the root of a component, branch or row. The client
 * parses each such root on its own, without the `<svg>` that it goes into, and
 * a browser does not draw it unless it still gets the SVG namespace.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { each, ErrorBoundary, hydrate, show, switchMatch } from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const SVG = 'http://www.w3.org/2000/svg';
const HTML = 'http://www.w3.org/1999/xhtml';

let mounted: Mounted[] = [];
let [on, setOn] = signal(true);
let [items, setItems] = signal<number[]>([1, 2]);
let [value, setValue] = signal<unknown>(1);

beforeEach(() => {
  [on, setOn] = signal(true);
  [items, setItems] = signal<number[]>([1, 2]);
  [value, setValue] = signal<unknown>(1);
});

afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
});

const scope = {
  each, ErrorBoundary, show, switchMatch,
  on: () => on(), items: () => items(), value: () => value(),
};

async function mountBoth(jsx: string, helpers = '') {
  const App = compileApp(jsx, scope, helpers);
  const both = { client: mountClient(App), hydrated: await mountHydrated(App) };
  mounted.push(both.client, both.hydrated);
  return both;
}

/** What a browser makes of the page's HTML: every element has the namespace that it should have. */
function expectParsedNamespaces({ container }: Mounted) {
  const parsed = document.createElement('div');
  parsed.innerHTML = container.innerHTML;
  const names = (root: Element) =>
    [...root.querySelectorAll('*')].map((el) => `${el.namespaceURI} ${el.localName}`);
  expect(names(container)).toEqual(names(parsed));
}

const helpers = `
  function Dot(props) { return <circle id={props.id ?? 'dot'} r="1" />; }
  function Group(props) { return <g id="group">{props.children}</g>; }
  function Shape() { return show(() => on(), () => <Dot id="on" />, () => <rect id="off" />); }
  function Fails() { throw new Error('x'); }
`;

describe.each([
  ['a branch', '{show(() => on(), () => <circle id="on" />, () => <rect id="off" />)}'],
  ['a branch with children',
    '{show(() => on(), () => <g id="on"><circle /><text>a</text></g>, () => <g id="off"><path /></g>)}'],
  ['a branch with several roots',
    '{show(() => on(), () => <><circle id="on" /><circle /></>, () => <><rect id="off" /><rect /></>)}'],
  ['switchMatch()', '{switchMatch(() => on() ? "a" : "b", { a: () => <path id="on" />, b: () => <line id="off" /> })}'],
  ['a conditional', '{on() ? <use id="on" /> : <image id="off" />}'],
  ['a component', '<Shape />'],
  ['a branch in a component', '<Group>{show(() => on(), () => <Dot id="on" />, () => <rect id="off" />)}</Group>'],
  ['a fallback', '<ErrorBoundary fallback={() => <Shape />}><Fails /></ErrorBoundary>'],
])('%s', (_, jsx) => {
  it('is SVG when it is created, hydrated and swapped', async () => {
    const both = await mountBoth(`<svg><g>${jsx}</g></svg>`, helpers);
    for (const state of [true, false, true]) {
      setOn(state);
      flushSync();
      for (const page of Object.values(both)) {
        expect(page.container.querySelector(state ? '#on' : '#off')!.namespaceURI).toBe(SVG);
        expectParsedNamespaces(page);
      }
    }
  });
});

it('rows', async () => {
  const both = await mountBoth(
    '<svg>{each(() => items(), (x) => <circle r={x} />, () => <text>none</text>)}</svg>',
  );
  for (const next of [[1, 2], [2, 3, 1], [], [4]]) {
    setItems(next);
    flushSync();
    for (const page of Object.values(both)) {
      const radii = [...page.container.querySelectorAll('circle')].map((el) => el.getAttribute('r'));
      expect(radii).toEqual(next.map(String));
      expectParsedNamespaces(page);
    }
  }
});

it('hydration keeps the elements of the server', async () => {
  const App = compileApp('<svg><Dot /><Dot />{each(() => items(), (x) => <Dot id={x} />)}</svg>', scope, helpers);
  const { serverHtml } = await mountHydrated(App);
  const container = document.createElement('div');
  container.innerHTML = serverHtml;
  const circles = [...container.querySelectorAll('circle')];
  mounted.push({ container, dispose: hydrate(App, container) });
  expect(circles).toHaveLength(4);
  expect([...container.querySelectorAll('circle')]).toEqual(circles);
  for (const [i, el] of container.querySelectorAll('circle').entries()) expect(el).toBe(circles[i]);
});

it('JSX in a component prop takes the place of the server\'s copy', async () => {
  const both = await mountBoth(
    '<svg><Labelled icon={<circle id="icon" />}><rect id="child" /></Labelled></svg>',
    'function Labelled(props) { return <g>{props.icon}{props.children}</g>; }',
  );
  for (const page of Object.values(both)) {
    expect([...page.container.querySelectorAll('[id]')].map((el) => el.id)).toEqual(['icon', 'child']);
    expectParsedNamespaces(page);
  }
});

describe('names with case', () => {
  it('keeps them in roots', async () => {
    const both = await mountBoth(
      `<svg><defs>{show(() => on(), () => <Marks />, () => <linearGradient id="off" gradientUnits="userSpaceOnUse" />)}</defs></svg>`,
      `function Marks() { return <symbol id="on" viewBox="0 0 1 1" preserveAspectRatio={value()}><clipPath clipPathUnits={value()} /></symbol>; }`,
    );
    setValue('none');
    for (const state of [true, false, true]) {
      setOn(state);
      flushSync();
      for (const page of Object.values(both)) {
        if (state) {
          const symbol = page.container.querySelector('#on')!;
          expect(symbol.getAttribute('viewBox')).toBe('0 0 1 1');
          expect(symbol.getAttribute('preserveAspectRatio')).toBe('none');
          expect(symbol.firstElementChild!.localName).toBe('clipPath');
          expect(symbol.firstElementChild!.getAttribute('clipPathUnits')).toBe('none');
        } else {
          const gradient = page.container.querySelector('#off')!;
          expect(gradient.localName).toBe('linearGradient');
          expect(gradient.getAttribute('gradientUnits')).toBe('userSpaceOnUse');
        }
        expectParsedNamespaces(page);
      }
    }
  });
});

describe('dynamic attributes of a root', () => {
  // `cx`, `viewBox` and `className` are read-only objects in SVG.
  it.each([
    ['cx', 'circle', 'cx', 5],
    ['viewBox', 'symbol', 'viewBox', '0 0 5 5'],
    ['fill', 'circle', 'fill', 'red'],
    ['class', 'circle', 'class', 'a b'],
    ['className', 'circle', 'class', { a: true, b: true }],
    ['data-x', 'circle', 'data-x', 'y'],
    ['style', 'circle', 'style', 'color: red;'],
  ])('%s', async (prop, tag, attribute, next) => {
    for (const attr of [`${prop}={value()}`, `{...{ ${JSON.stringify(prop)}: value() }}`]) {
      setValue(next);
      const both = await mountBoth(`<svg>{show(() => true, () => <${tag} ${attr} />)}</svg>`);
      for (const page of Object.values(both)) {
        const el = page.container.querySelector(tag)!;
        const text = prop === 'className' ? 'a b' : String(next);
        expect(el.namespaceURI).toBe(SVG);
        expect(el.getAttribute(attribute)).toBe(text);
        for (const off of [null, undefined, false]) {
          setValue(off);
          flushSync();
          expect(el.getAttribute(attribute) ?? '').toBe('');
          setValue(next);
          flushSync();
          expect(el.getAttribute(attribute)).toBe(text);
        }
      }
    }
  });
});

describe('foreignObject', () => {
  it('has HTML in it, as a root and around branches', async () => {
    const both = await mountBoth(
      `<svg>{show(() => on(),
        () => <foreignObject id="on"><div>{show(() => on(), () => <a id="link">b</a>)}</div></foreignObject>,
        () => <foreignObject id="off">{show(() => !on(), () => <a id="link"><svg><a id="inner" /></svg></a>)}</foreignObject>,
      )}</svg>`,
    );
    for (const state of [true, false, true]) {
      setOn(state);
      flushSync();
      for (const page of Object.values(both)) {
        expect(page.container.querySelector(state ? '#on' : '#off')!.localName).toBe('foreignObject');
        expect(page.container.querySelector('#link')!.namespaceURI).toBe(HTML);
        expectParsedNamespaces(page);
      }
    }
  });
});

describe('tags that are in both HTML and SVG', () => {
  it.each(['a', 'title', 'style', 'script'])('%s follows what is around it', async (tag) => {
    const both = await mountBoth(
      `<div><svg>{show(() => on(), () => <${tag} id="in">x</${tag}>, () => <${tag} id="in">y</${tag}>)}</svg>
        {show(() => on(), () => <${tag} id="out">x</${tag}>, () => <${tag} id="out">y</${tag}>)}</div>`,
    );
    for (const state of [true, false, true]) {
      setOn(state);
      flushSync();
      for (const page of Object.values(both)) {
        for (const [id, namespace] of [['in', SVG], ['out', HTML]]) {
          const el = page.container.querySelector(`#${id}`)!;
          expect(el.namespaceURI).toBe(namespace);
          expect(el.textContent).toBe(state ? 'x' : 'y');
        }
      }
    }
  });

  it('follows its content, or its xmlns, in a component of its own', async () => {
    const both = await mountBoth(
      '<svg>{show(() => on(), () => <Links />, () => <><Links /><Links /></>)}</svg>',
      `function Links() { return <><Shape /><Late /><Bare><circle /></Bare></>; }
       function Shape() { return <a><circle /></a>; }
       function Late() { return <a>{show(() => true, () => <circle />)}</a>; }
       function Bare(props) { return <a xmlns="${SVG}">{props.children}</a>; }`,
    );
    for (const state of [true, false, true]) {
      setOn(state);
      flushSync();
      for (const page of Object.values(both)) {
        expect(page.container.querySelectorAll('a')).toHaveLength(state ? 3 : 6);
        expectParsedNamespaces(page);
      }
    }
  });
});
