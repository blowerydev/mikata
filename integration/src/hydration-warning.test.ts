/** In development, hydration warns when the page does not say what the server sent. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { signal } from '@mikata/reactivity';
import { renderToString } from '@mikata/server';
import { RingProgress, Stack, VirtualList } from '@mikata/ui';
import { compileApp, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
const warn = vi.fn();
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(warn); });
afterEach(() => {
  for (const { dispose } of mounted.splice(0)) dispose();
  vi.restoreAllMocks();
  warn.mockReset();
});

/** Render with `n` as 0 on the server, and as 1 in the browser. */
async function differ(jsx: string, helpers = ''): Promise<string> {
  const [n, setN] = signal(0);
  const App = compileApp(jsx, { ...runtime, VirtualList, n }, helpers);
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  setN(1);
  mounted.push({ container, dispose: runtime.hydrate(App, container) });
  return warn.mock.calls.map(([message]) => message as string).join('\n');
}

it.each([
  ['<p>{n()}</p>', 'in <p>: the server rendered "0", and the client "1"'],
  ['<p class="a b">at {n()} h</p>', 'in <p.a>: the server rendered "at 0 h", and the client "at 1 h"'],
  ['<p id="x">{`at ${n()}`}</p>', 'in <p#x>: the server rendered "at 0", and the client "at 1"'],
  ['<main>{n() ? <b>1</b> : <i>0</i>}</main>', 'in <main>: the server rendered <i>, and the client <b>'],
  ['<main><u />{n() ? <b>1</b> : null}<s /></main>', 'in <main>: the server rendered nothing, and the client <b>'],
  ['<ul>{each(() => n() ? [] : [1, 2, 3, 4, 5], (x) => <li>{x}</li>)}</ul>', 'in <ul>: the server rendered <li>, <li>, <li>, 2 more, and the client nothing'],
])('warns about %s', async (jsx, message) => {
  const warning = await differ(jsx);
  expect(warning).toContain(message);
  expect(warn).toHaveBeenCalledOnce();
});

it('lists the first few of many in one warning', async () => {
  const warning = await differ(`<main>${'<p>{n()}</p>'.repeat(8)}</main>`);
  expect(warning.match(/ {2}- in <p>/g)).toHaveLength(5);
  expect(warning).toContain('- and 3 more');
  expect(warn).toHaveBeenCalledOnce();
});

describe('does not warn', () => {
  it('about rows that only the browser can measure', async () => {
    const rows = `<VirtualList data={["a", "b"]} itemSize={10} size={50} renderItem={(item) => <b>{item}</b>} />`;
    // JSX in a variable is built again, which is a repair.
    const warning = await differ('<App2 />', `function App2() { const a = <i>x</i>; return <main>{a}${rows}</main>; }`);
    expect(mounted[0]!.container.querySelectorAll('.mkt-virtual-list__item b')).toHaveLength(2);
    expect(warning).toBe('');
  });

  it('when the server verifies a page with other components in a slot', async () => {
    const App = compileApp(
      '<main>{["p", "div", "x"].map((kind) => kind === "p" ? <div class="c"><span>{kind}</span></div> : <Stack>{kind}</Stack>)}</main>',
      { ...runtime, Stack },
    );
    await renderToString(App, { verifyHydration: true });
    await renderToString(compileApp('<RingProgress sections={[{ value: 40, color: "red" }]} label="40%" />', { RingProgress }), { verifyHydration: true });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['about attributes', '<p title={String(n())}>x</p>', ''],
    ['about spaces', '<p>{n() ? " x" : "x"}</p>', ''],
    ['if JSX in a variable is built again', '<App2 />', 'function App2() { const a = <b>b</b>; const c = <i>{"i"}</i>; return <main>{c}{a}<>{"t"}{"u"}</></main>; }'],
    ['about JSX in props', '<Card title={<b>t</b>}>c</Card>', 'function Card(props) { return <div>{props.children}<h2>{props.title}</h2></div>; }'],
    ['about what a ref adds', '<main><div ref={(el) => el.appendChild(document.createElement("canvas"))} /></main>', ''],
    ['about wrappers and markers', '<table><tbody>{show(() => true, () => <><tr><td>1</td></tr><tr><td>2</td></tr></>)}</tbody></table>', ''],
  ])('%s', async (_name, jsx, helpers) => {
    expect(await differ(jsx, helpers)).toBe('');
  });
});
