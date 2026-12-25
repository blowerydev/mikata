/**
 * Hot reload end to end: evaluates the code the compiler emits against the
 * real runtime, and drives `import.meta.hot` the way Vite does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ts from 'typescript';
import * as runtime from '@mikata/runtime';
import * as reactivity from '@mikata/reactivity';
import mikata from '@mikata/compiler';

type Module = Record<string, any>;

/** A module under HMR: `update()` re-evaluates it and runs the accept callback. */
function hotModule(file: string) {
  const plugin = mikata({ hmr: true }) as any;
  plugin.config({}, { command: 'serve' });
  let accept: ((mod: Module) => void) | undefined;

  function evaluate(source: string): Module {
    const { code } = plugin.transform(source, file);
    const js = ts.transpileModule(code.replaceAll('import.meta.hot', '__hot'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports: Module = {};
    const require = (id: string) => {
      if (id === '@mikata/runtime') return runtime;
      if (id === '@mikata/reactivity') return reactivity;
      throw new Error(`Unexpected import ${id}`);
    };
    const hot = { accept: (cb: (mod: Module) => void) => { accept = cb; } };
    new Function('exports', 'require', '__hot', js)(exports, require, hot);
    return exports;
  }

  return {
    load: evaluate,
    update(source: string) {
      // Vite calls the callback of the version being replaced.
      const previous = accept!;
      previous(evaluate(source));
    },
  };
}

describe('hot reload through compiled modules', () => {
  let container: HTMLElement;
  let dispose: (() => void) | undefined;
  let errors: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    container.remove();
    expect(errors).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  function mount(Comp: any) {
    dispose = runtime.render(() => runtime._createComponent(Comp, {}), container);
  }

  it.each([
    ['named', (v: number) => `export function App() { return <p>v${v}</p>; }`, 'App'],
    ['default', (v: number) => `export default function App() { return <p>v${v}</p>; }`, 'default'],
    ['arrow', (v: number) => `export const App = () => <p>v${v}</p>;`, 'App'],
  ])('applies repeated edits to a %s export', (kind, source, name) => {
    const mod = hotModule(`src/${kind}.tsx`);
    mount(mod.load(source(1))[name]);
    expect(container.innerHTML).toContain('<p>v1</p>');
    mod.update(source(2));
    expect(container.innerHTML).toContain('<p>v2</p>');
    mod.update(source(3));
    expect(container.innerHTML).toContain('<p>v3</p>');
    expect(container.querySelectorAll('p')).toHaveLength(1);
  });

  it('applies edits to a component the module does not export', () => {
    const source = (v: number) => `
      function Label() { return <b>v${v}</b>; }
      export function App() { return <p><Label /></p>; }
    `;
    const mod = hotModule('src/local.tsx');
    mount(mod.load(source(1)).App);
    mod.update(source(2));
    expect(container.querySelector('p')!.textContent).toBe('v2');
    expect(container.querySelectorAll('b')).toHaveLength(1);
  });

  it.each([
    ['conditional', '{on() ? <Label /> : <i>off</i>}'],
    ['show()', '{show(on, () => <Label />, () => <i>off</i>)}'],
    ['switchMatch()', `{switchMatch(() => on() ? 'a' : 'b', { a: () => <Label />, b: () => <i>off</i> })}`],
    ['each()', '{each(() => on() ? [1] : [], () => <Label />, () => <i>off</i>)}'],
  ])('leaves nothing behind when an updated component is toggled off by %s', (kind, slot) => {
    const source = (v: number) => `
      import { show, switchMatch, each } from '@mikata/runtime';
      import { signal } from '@mikata/reactivity';
      function Label() { return <b>v${v}</b>; }
      export const [on, setOn] = signal(true);
      export function App() { return <p>{'x'}${slot}<u>end</u></p>; }
    `;
    // Only Label is edited, so keep it in a module of its own scope.
    const mod = hotModule(`src/toggle-${kind}.tsx`);
    const first = mod.load(source(1));
    mount(first.App);
    runtime._hotReplace(`src/toggle-${kind}.tsx::Label`, () => {
      const el = document.createElement('b');
      el.textContent = 'v2';
      return el;
    });
    expect(container.querySelector('p')!.textContent).toBe('xv2end');
    first.setOn(false);
    reactivity.flushSync();
    expect(container.querySelector('p')!.textContent).toBe('xoffend');
    first.setOn(true);
    reactivity.flushSync();
    expect(container.querySelector('p')!.textContent).toBe('xv2end');
  });

  it('keeps the updated component reactive', () => {
    const source = (label: string) => `
      import { signal } from '@mikata/reactivity';
      export function Counter() {
        const [count, setCount] = signal(0);
        return <button onClick={() => setCount(count() + 1)}>${label} {count()}</button>;
      }
    `;
    const mod = hotModule('src/reactive.tsx');
    mount(mod.load(source('old')).Counter);
    mod.update(source('new'));
    const button = container.querySelector('button')!;
    button.click();
    reactivity.flushSync();
    expect(button.textContent).toMatch(/new\s+1/);
  });
});
