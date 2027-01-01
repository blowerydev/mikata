/** `renderToString()` with `generate: 'ssr'` marks its slots, so hydration uses all of its elements. */
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToStaticString, renderToString } from '@mikata/server';
import { compileApp } from './compile-app';

let warn: MockInstance;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warn.mockRestore(); });

const helpers = `
  const Two = () => <><i>{n()}</i><i>two</i></>;
  const One = () => <b>{n()}</b>;
  const Text = () => <>t<i>x</i></>;
  const Nested = () => <>{show(() => n(), () => <><s>1</s><s>2</s></>)}<b>3</b></>;
  const Wrap = (props) => <div>{props.children}<hr /></div>;
  const Row = (props) => <tr><td>{props.x}</td></tr>;
`;
// Its branch has several roots, and all of them are empty.
const EMPTY_BRANCH = "{[show(() => true, () => <>{none()}{none()}</>), '']}";
const scope = { ...runtime, n: () => 1, none: () => '' };
const visible = (element: Element) => element.innerHTML.replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');

const groups: [open: string, close: string, parts: string[], last: string[]][] = [
  ['<section>', '</section>', [
    '<Two />', '<One />', '<Text />', '<Nested />', '<Wrap><i>a</i>{n()}<Two /></Wrap>', '{n()}', '{null}', '<u>s</u>', 'text',
    '{[1, 2].map((x) => <em>{x}</em>)}', '<>{[1, 2].map((x) => <i>{x}</i>)}</>',
    '{show(() => true, () => <><s>1</s><s>2</s></>)}', '{show(() => false, () => <s>1</s>)}', '{show(() => n(), () => <Nested />)}',
    '{each(() => [1, 2], (x) => <q>{x}</q>)}', '{each(() => [1, 2], (x) => <><q>{x}</q><q>y</q></>)}',
    '<ErrorBoundary fallback={() => <i>e</i>}><u>1</u><u>2</u></ErrorBoundary>', '<Dynamic component={One} />',
  ], ['', '<Two />']],
  ['<table><tbody>', '</tbody></table>', [
    '<Row x="1" />', '<tr><td>{n()}a</td></tr>', '{[1, 2].map((x) => <tr><td>{x}</td></tr>)}',
    '{show(() => true, () => <><tr><td>s</td></tr><tr><td>t</td></tr></>)}',
    '{each(() => [1, 2], (x) => <><tr><td>{x}</td></tr><tr><td>y</td></tr></>)}', EMPTY_BRANCH,
  ], ['', '<Row x="2" />']],
  ['<select>', '</select>', [
    '<option>{n()}!</option>', '{[1, 2].map((x) => <option>{x}!</option>)}', '{each(() => [1, 2], (x) => <option>{x}</option>)}', EMPTY_BRANCH,
  ], ['', '<option>z</option>']],
  ['<svg>', '</svg>', [
    '{show(() => true, () => <><circle r="1" /><circle r="2" /></>)}', '<text>{n()}!</text>', '{[1, 2].map((x) => <path d="M0" />)}', EMPTY_BRANCH,
  ], ['', '<path />']],
];

it.each(groups.flatMap(([open, close, parts, last]) => parts.map((first) => [open + first, close, parts, last] as const)))(
  '%s…%s', { timeout: 30_000 }, async (first, close, parts, last) => {
    for (const jsx of ['', ...parts].flatMap((second) => last.map((third) => first + second + third + close))) {
      const App = compileApp(jsx, scope, helpers);
      const client = document.createElement('div');
      runtime.render(App, client);
      const container = document.createElement('div');
      container.innerHTML = (await renderToString(compileApp(jsx, scope, helpers, 'ssr'))).html;
      const elements = [...container.querySelectorAll('*')].filter((element) => element.localName !== 'mkt-slot');
      const dispose = runtime.hydrate(App, container);
      const now = new Set(container.querySelectorAll('*'));
      expect({ jsx, html: visible(container), rebuilt: elements.filter((element) => !now.has(element)).length, warned: warn.mock.calls.length })
        .toEqual({ jsx, html: visible(client), rebuilt: 0, warned: 0 });
      expect(container.querySelector('[data-mkt-slots]')).toBeNull();
      dispose();
    }
  },
);

it('renderToStaticString() writes no marks, and renderToString() does again after it', async () => {
  const App = compileApp('<main>{n()}!<Two />{null}<><i /><b /></></main>', scope, helpers, 'ssr') as () => never;
  const html = '<main>1!<i>1</i><i>two</i><i></i><b></b></main>';
  expect(renderToStaticString(App).html).toBe(html);
  expect(() => renderToStaticString(() => { throw new Error('x'); })).toThrow('x');
  expect((await renderToString(App)).html).toBe(
    '<main data-mkt-slots><!--mkt-slot-->1<!--/mkt-slot-->!<!--mkt-slot--><i>1</i><i>two</i><!--/mkt-slot--><!--slot--><!--mkt-slot--><i></i><b></b><!--/mkt-slot--></main>');
});
