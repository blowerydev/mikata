/** Evaluates compiled JSX against the real runtime and checks that it updates. */
import { afterEach, expect, it } from 'vitest';
import ts from 'typescript';
import * as runtime from '@mikata/runtime';
import * as reactivity from '@mikata/reactivity';
import mikata from '@mikata/compiler';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

/** Mount `<App />` from the source, with `value`/`setValue` as a signal in scope. */
function mount<T>(jsx: string, initial: T) {
  const plugin = mikata() as any;
  plugin.config({}, { command: 'build' });
  const { code } = plugin.transform(`export function App(props) { return ${jsx}; }`, '/app/App.tsx');
  const js = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const [value, setValue] = reactivity.signal<T>(initial);
  const exports: Record<string, any> = {};
  const require = (id: string) => (id === '@mikata/runtime' ? runtime : reactivity);
  new Function('exports', 'require', 'value', js)(exports, require, value);
  const container = document.createElement('div');
  const children = document.createElement('i');
  dispose = runtime.render(() => runtime._createComponent(exports.App, { children }), container);
  return {
    html: () => container.innerHTML.replace(/<!---->/g, ''),
    set(next: T) {
      setValue(() => next);
      reactivity.flushSync();
    },
  };
}

it.each([
  ['text', '<p>{value()?.name}</p>', '<p>Ada</p>'],
  ['a deeper read', '<p>{value()?.name.toUpperCase()}</p>', '<p>ADA</p>'],
  ['an optional call', '<p>{value()?.name?.toLowerCase()}</p>', '<p>ada</p>'],
  ['a condition', '<div>{value()?.name ? <b>yes</b> : null}</div>', '<div><b>yes</b></div>'],
  ['an attribute', '<p id={value()?.name}></p>', '<p id="Ada"></p>'],
  ['an optional map', '<ul>{value()?.tags.map((tag) => <li>{tag}</li>)}</ul>', '<ul><li>x</li></ul>'],
  ['an optional map call', '<ul>{value()?.tags?.map?.((tag) => <li>{tag}</li>)}</ul>', '<ul><li>x</li></ul>'],
  ['a constructor argument', '<p>{new String(value()?.name ?? "")}</p>', '<p>Ada</p>'],
  ['satisfies', '<p>{(value()?.name) satisfies unknown}</p>', '<p>Ada</p>'],
  ['a sequence', '<p>{(0, value()?.name)}</p>', '<p>Ada</p>'],
  ['a tagged template', '<p>{String.raw`${value()?.name ?? ""}`}</p>', '<p>Ada</p>'],
])('updates %s read through an optional signal value', (_, jsx, html) => {
  const app = mount<{ name: string; tags: string[] } | undefined>(jsx, undefined);
  expect(app.html()).not.toBe(html);
  app.set({ name: 'Ada', tags: ['x'] });
  expect(app.html()).toBe(html);
  app.set(undefined);
  expect(app.html()).not.toBe(html);
});

it('renders nothing for a boolean', () => {
  const app = mount('<p>{value() > 1 && "many"}</p>', 1);
  expect(app.html()).toBe('<p></p>');
  app.set(2);
  expect(app.html()).toBe('<p>many</p>');
  expect(mount('<p>{!value()}</p>', 1).html()).toBe('<p></p>');
});

it('renders a node held in a variable', () => {
  const jsx = '((icon) => <p>{icon}</p>)(props.children)';
  expect(mount(jsx, 0).html()).toBe('<p><i></i></p>');
});

it('updates a signal getter passed as a child', () => {
  const app = mount('<p>{value}</p>', 1);
  expect(app.html()).toBe('<p>1</p>');
  app.set(2);
  expect(app.html()).toBe('<p>2</p>');
});

it.each(['props.children', 'props?.children', 'props.children ?? null'])('renders the node in {%s}', (expression) => {
  expect(mount(`<p>{${expression}}</p>`, 0).html()).toBe('<p><i></i></p>');
});
