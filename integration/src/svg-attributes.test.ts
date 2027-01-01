/**
 * SVG attributes under their JSX names. The JSX types offer `strokeWidth`, but
 * a browser only knows `stroke-width`.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
import { SVG_NAMES as COMPILER_NAMES } from '../../packages/compiler/src/svg';
import { SVG_NAMES as RUNTIME_NAMES } from '../../packages/runtime/src/svg-names';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const XLINK = 'http://www.w3.org/1999/xlink';

const NAMES = [
  ['strokeWidth', 'stroke-width', 'path', 2, 3],
  ['strokeLinecap', 'stroke-linecap', 'path', 'round', 'square'],
  ['strokeLinejoin', 'stroke-linejoin', 'path', 'round', 'bevel'],
  ['strokeDasharray', 'stroke-dasharray', 'path', '4 2', '1 1'],
  ['strokeDashoffset', 'stroke-dashoffset', 'path', 1, 5],
  ['strokeOpacity', 'stroke-opacity', 'path', 0.5, 0],
  ['fillOpacity', 'fill-opacity', 'path', 0.5, 0],
  ['fillRule', 'fill-rule', 'path', 'evenodd', 'nonzero'],
  ['clipRule', 'clip-rule', 'path', 'evenodd', 'nonzero'],
  ['clipPath', 'clip-path', 'path', 'url(#a)', 'url(#b)'],
  ['dominantBaseline', 'dominant-baseline', 'text', 'middle', 'hanging'],
  ['textAnchor', 'text-anchor', 'text', 'middle', 'end'],
  ['xlinkHref', 'xlink:href', 'use', '#a', '#b'],
  // The real names work as well.
  ['stroke-width', 'stroke-width', 'path', 2, 3],
  ['clip-path', 'clip-path', 'path', 'url(#a)', 'url(#b)'],
  // These really have case.
  ['viewBox', 'viewBox', 'svg', '0 0 1 1', '0 0 2 2'],
  ['pathLength', 'pathLength', 'path', 10, 20],
  ['gradientUnits', 'gradientUnits', 'linearGradient', 'userSpaceOnUse', 'objectBoundingBox'],
  ['clipPathUnits', 'clipPathUnits', 'clipPath', 'userSpaceOnUse', 'objectBoundingBox'],
] as const;

let mounted: Mounted[] = [];
let [value, setValue] = signal<unknown>(1);

beforeEach(() => {
  [value, setValue] = signal<unknown>(1);
});

afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
});

/** Mounts `jsx` on the client and hydrated, and returns what both compiler targets render on the server. */
async function mountAll(jsx: string, scope: Record<string, unknown> = {}, helpers = '') {
  const all = { value: () => value(), ...scope };
  const App = compileApp(jsx, all, helpers);
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  mounted.push(client, hydrated);
  const { html } = await renderToString(compileApp(jsx, all, helpers, 'ssr'));
  return { client, hydrated, serverHtml: [hydrated.serverHtml, html] };
}

function parse(html: string): Element {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

const quote = JSON.stringify;

describe.each(NAMES)('%s', (prop, attribute, tag, first, second) => {
  /** The attribute has the value under its real name, and there is nothing else on the element. */
  function expectAttribute(root: Element, expected: unknown) {
    const el = root.querySelector('#it')!;
    const attrs = [...el.attributes].filter(({ name }) => name !== 'id');
    expect(attrs.map(({ name, value }) => [name, value])).toEqual([[attribute, String(expected)]]);
    // A browser ignores `xlink:href` without its namespace.
    if (attribute === 'xlink:href') expect(el.getAttributeNS(XLINK, 'href')).toBe(String(expected));
  }

  // An element of a template, and the root of one.
  const inSvg = (attr: string) => [
    `<div><svg><g><${tag} id="it" ${attr} /></g></svg></div>`,
    `<svg><Shape /></svg>`,
  ].map((jsx) => [jsx, `function Shape() { return <${tag} id="it" ${attr} />; }`] as const);

  it.each([
    ['a literal', `${prop}=${quote(String(first))}`],
    ['a literal in braces', `${prop}={${quote(first)}}`],
    ['a variable', `${prop}={first}`],
    ['a spread', '{...props}'],
  ])('%s', async (_, attr) => {
    for (const [jsx, helpers] of inSvg(attr)) {
      const { client, hydrated, serverHtml } = await mountAll(
        jsx, { first, props: { [prop]: first } }, helpers,
      );
      for (const html of serverHtml) {
        expect(html).toContain(`${attribute}="${first}"`);
        expectAttribute(parse(html), first);
      }
      expectAttribute(client.container, first);
      expectAttribute(hydrated.container, first);
    }
  });

  it.each([
    ['a signal', `${prop}={value()}`],
    ['a signal in a spread', `{...{ ${quote(prop)}: value() }}`],
  ])('%s', async (_, attr) => {
    for (const [jsx, helpers] of inSvg(attr)) {
      setValue(first);
      const { client, hydrated, serverHtml } = await mountAll(jsx, {}, helpers);
      for (const html of serverHtml) expectAttribute(parse(html), first);
      for (const { container } of [client, hydrated]) {
        for (const next of [first, second, null, first, undefined, second, false, first]) {
          setValue(next);
          flushSync();
          if (next == null || next === false) {
            expect(container.querySelector('#it')!.hasAttribute(attribute)).toBe(false);
          } else {
            expectAttribute(container, next);
          }
        }
      }
    }
  });
});

it('tags that are in both HTML and SVG follow what is around them', async () => {
  const { client, hydrated, serverHtml } = await mountAll(
    `<div><svg><a strokeWidth="1" {...{ fillRule: 'evenodd' }} clipPath={value()}>x</a></svg>
      <a strokeWidth="1" {...{ fillRule: 'evenodd' }} clipPath={value()}>y</a></div>`,
  );
  const pages = [client.container, hydrated.container, ...serverHtml.map(parse)];
  for (const page of pages) {
    const [inSvg, inHtml] = [...page.querySelectorAll('a')].map(
      (el) => [...el.attributes].map(({ name }) => name).sort(),
    );
    expect(inSvg).toEqual(['clip-path', 'fill-rule', 'stroke-width']);
    expect(inHtml).toEqual(['clippath', 'fillrule', 'strokewidth']);
  }
});

describe('are left alone on', () => {
  it.each([
    ['HTML elements', '<div id="it" ATTRS />'],
    ['custom elements', '<my-icon id="it" ATTRS />'],
    ['HTML in foreignObject', '<svg><foreignObject><my-icon id="it" ATTRS /></foreignObject></svg>'],
  ])('%s', async (_, jsx) => {
    const { client, hydrated, serverHtml } = await mountAll(
      jsx.replace('ATTRS', `strokeWidth="1" clipPath={value()} {...{ fillRule: 'evenodd' }}`),
    );
    for (const page of [client.container, hydrated.container, ...serverHtml.map(parse)]) {
      const names = [...page.querySelector('#it')!.attributes].map(({ name }) => name).sort();
      expect(names).toEqual(['clippath', 'fillrule', 'id', 'strokewidth']);
    }
  });

  it('components', async () => {
    const seen: string[][] = [];
    await mountAll(
      `<svg><Icon strokeWidth="1" clipPath={value()} {...{ fillRule: 'evenodd' }} /></svg>`,
      { seen },
      'function Icon(props) { seen.push(Object.keys(props)); return <g />; }',
    );
    expect(seen.length).toBeGreaterThan(2);
    for (const keys of seen) expect(keys).toEqual(['strokeWidth', 'clipPath', 'fillRule']);
  });
});

it('uses the same names in the compiler and the runtime', () => {
  expect(RUNTIME_NAMES).toEqual(COMPILER_NAMES);
});
