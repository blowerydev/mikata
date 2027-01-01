/**
 * Tests for the HMR (Hot Module Replacement) runtime.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { _registerComponent, _hotReplace } from '../src/hmr';
import { _createComponent } from '../src/component';
import { createContext, inject, provide } from '../src/context';
import { createScope, flushSync, getCurrentScope, onCleanup, renderEffect, signal } from '@mikata/reactivity';
import { Dynamic, show } from '../src/control-flow';
import { ErrorBoundary } from '../src/error-boundary';
import { lazy } from '../src/lazy';
import { portal } from '../src/portal';
import { render } from '../src/render';
import { Suspense, SUSPENSE_CONTEXT_KEY, type SuspenseBoundary } from '../src/suspense';
import { transition, transitionGroup } from '../src/transition';

// @ts-expect-error - define __DEV__ for tests
globalThis.__DEV__ = true;

describe('HMR Runtime', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('_registerComponent returns a proxy that delegates to the component', () => {
    function Counter() {
      const el = document.createElement('div');
      el.textContent = 'Count: 0';
      return el;
    }

    const Proxy = _registerComponent('test::Counter', Counter);
    const node = _createComponent(Proxy as any, {});
    container.appendChild(node);

    expect(container.textContent).toBe('Count: 0');
  });

  it('_hotReplace swaps component instances in the DOM', async () => {
    function CounterV1() {
      const el = document.createElement('div');
      el.textContent = 'v1';
      return el;
    }

    const id = 'test::CounterSwap';
    const Proxy = _registerComponent(id, CounterV1);
    const node = _createComponent(Proxy as any, {});
    container.appendChild(node);

    expect(container.textContent).toBe('v1');

    // Wait for the microtask that captures parent reference
    await new Promise<void>((r) => queueMicrotask(r));

    // Hot replace with v2
    function CounterV2() {
      const el = document.createElement('div');
      el.textContent = 'v2';
      return el;
    }

    _hotReplace(id, CounterV2);

    expect(container.textContent).toBe('v2');
  });

  it('_hotReplace preserves DOM position among siblings', async () => {
    const before = document.createElement('span');
    before.textContent = 'before';
    const after = document.createElement('span');
    after.textContent = 'after';

    function CompV1() {
      const el = document.createElement('span');
      el.textContent = 'v1';
      return el;
    }

    const id = 'test::PositionComp';
    const Proxy = _registerComponent(id, CompV1);

    container.appendChild(before);
    const node = _createComponent(Proxy as any, {});
    container.appendChild(node);
    container.appendChild(after);

    expect(container.textContent).toBe('beforev1after');

    await new Promise<void>((r) => queueMicrotask(r));

    function CompV2() {
      const el = document.createElement('span');
      el.textContent = 'v2';
      return el;
    }

    _hotReplace(id, CompV2);

    expect(container.textContent).toBe('beforev2after');
  });

  it('_hotReplace passes props to the new component', async () => {
    function GreetV1(props: { name: string }) {
      const el = document.createElement('div');
      el.textContent = `Hello ${props.name} v1`;
      return el;
    }

    const id = 'test::GreetHMR';
    const Proxy = _registerComponent(id, GreetV1);
    const node = _createComponent(Proxy as any, { name: 'Alice' });
    container.appendChild(node);

    expect(container.textContent).toBe('Hello Alice v1');

    await new Promise<void>((r) => queueMicrotask(r));

    function GreetV2(props: { name: string }) {
      const el = document.createElement('div');
      el.textContent = `Hi ${props.name} v2`;
      return el;
    }

    _hotReplace(id, GreetV2);

    expect(container.textContent).toBe('Hi Alice v2');
  });

  it('_hotReplace handles errors gracefully in dev mode', async () => {
    function WorkingComp() {
      const el = document.createElement('div');
      el.textContent = 'works';
      return el;
    }

    const id = 'test::ErrorComp';
    const Proxy = _registerComponent(id, WorkingComp);
    const node = _createComponent(Proxy as any, {});
    container.appendChild(node);

    await new Promise<void>((r) => queueMicrotask(r));

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function BrokenComp() {
      throw new Error('component crashed');
    }

    _hotReplace(id, BrokenComp);

    // Should show error overlay, not crash
    expect(container.innerHTML).toContain('component crashed');
    expect(container.innerHTML).toContain('HMR');
    expect(consoleSpy).toHaveBeenCalled();

    consoleSpy.mockRestore();
  });

  it('_hotReplace recovers after an error on next successful update', async () => {
    function CompV1() {
      const el = document.createElement('div');
      el.textContent = 'v1';
      return el;
    }

    const id = 'test::RecoverComp';
    const Proxy = _registerComponent(id, CompV1);
    const node = _createComponent(Proxy as any, {});
    container.appendChild(node);

    await new Promise<void>((r) => queueMicrotask(r));

    // Break it
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    _hotReplace(id, () => { throw new Error('broken'); });
    expect(container.innerHTML).toContain('broken');

    await new Promise<void>((r) => queueMicrotask(r));

    // Fix it
    function CompV3() {
      const el = document.createElement('div');
      el.textContent = 'v3 recovered';
      return el;
    }

    _hotReplace(id, CompV3);
    expect(container.textContent).toContain('v3 recovered');

    consoleSpy.mockRestore();
  });

  it('_registerComponent proxy has the original function name', () => {
    function MyComponent() {
      return document.createElement('div');
    }

    const Proxy = _registerComponent('test::Named', MyComponent);
    expect(Proxy.name).toBe('MyComponent');
  });

  it('multiple instances are all replaced on hot update', async () => {
    function ItemV1() {
      const el = document.createElement('span');
      el.textContent = '[v1]';
      return el;
    }

    const id = 'test::MultiInstance';
    const Proxy = _registerComponent(id, ItemV1);

    // Create 3 instances
    for (let i = 0; i < 3; i++) {
      const node = _createComponent(Proxy as any, {});
      container.appendChild(node);
    }

    expect(container.textContent).toBe('[v1][v1][v1]');

    await new Promise<void>((r) => queueMicrotask(r));

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    function ItemV2() {
      const el = document.createElement('span');
      el.textContent = '[v2]';
      return el;
    }

    _hotReplace(id, ItemV2);

    expect(container.textContent).toBe('[v2][v2][v2]');

    consoleSpy.mockRestore();
  });

  describe('updates that pass the re-registered proxy', () => {
    // An updated module registers its component while it evaluates, so the
    // accept callback receives that module's proxy, not the raw function.
    const text = (value: string) => () => {
      const el = document.createElement('p');
      el.textContent = value;
      return el;
    };

    beforeEach(() => {
      vi.spyOn(console, 'log').mockImplementation(() => {});
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('swaps the instance on every update', () => {
      const id = 'test::ProxyUpdate';
      const V1 = _registerComponent(id, text('v1'));
      container.appendChild(_createComponent(V1, {}));

      for (const version of ['v2', 'v3', 'v4']) {
        _hotReplace(id, _registerComponent(id, text(version)));
        expect(container.innerHTML).toBe(`<p>${version}</p>`);
      }
    });

    it('keeps tracking instances after an update with a raw function', () => {
      const id = 'test::RawTwice';
      const V1 = _registerComponent(id, text('v1'));
      container.appendChild(_createComponent(V1, {}));
      _hotReplace(id, text('v2'));
      _hotReplace(id, text('v3'));
      expect(container.innerHTML).toBe('<p>v3</p>');
    });

    it('re-renders with the registered version when no component is passed', () => {
      const id = 'test::NoComponent';
      const V1 = _registerComponent(id, text('v1'));
      container.appendChild(_createComponent(V1, {}));
      _registerComponent(id, text('v2'));
      _hotReplace(id);
      expect(container.innerHTML).toBe('<p>v2</p>');
    });

    it('keeps the context of the component it replaces', () => {
      const Name = createContext('none');
      const id = 'test::Context';
      const child = (version: string) => () => text(`${version}:${inject(Name)}`)();
      const V1 = _registerComponent(id, child('v1'));
      const Parent = () => {
        provide(Name, 'provided');
        const root = document.createElement('div');
        root.appendChild(_createComponent(V1, {}));
        return root;
      };
      container.appendChild(_createComponent(Parent, {}));
      expect(container.textContent).toBe('v1:provided');

      _hotReplace(id, _registerComponent(id, child('v2')));
      expect(container.textContent).toBe('v2:provided');
    });

    it('disposes replaced scopes, and new ones along with their parent', () => {
      const disposed: string[] = [];
      const id = 'test::Dispose';
      const child = (version: string) => () => {
        onCleanup(() => disposed.push(version));
        return text(version)();
      };
      const V1 = _registerComponent(id, child('v1'));
      const parent = createScope(() => {
        container.appendChild(_createComponent(V1, {}));
      });
      _hotReplace(id, _registerComponent(id, child('v2')));
      expect(disposed).toEqual(['v1']);
      parent.dispose();
      expect(disposed).toEqual(['v1', 'v2']);
    });

    it('does not re-render an instance whose scope is already disposed', () => {
      const id = 'test::Unmounted';
      const V1 = _registerComponent(id, text('v1'));
      const parent = createScope(() => {
        container.appendChild(_createComponent(V1, {}));
      });
      parent.dispose();
      const next = vi.fn(text('v2'));
      _hotReplace(id, _registerComponent(id, next));
      expect(next).not.toHaveBeenCalled();
    });

    it('switches between an element and a fragment root', () => {
      const id = 'test::Fragment';
      const V1 = _registerComponent(id, text('v1'));
      container.appendChild(_createComponent(V1, {}));
      const fragment = () => {
        const frag = document.createDocumentFragment();
        frag.append(text('a')(), text('b')());
        return frag;
      };
      _hotReplace(id, _registerComponent(id, fragment));
      expect(container.textContent).toBe('ab');
      _hotReplace(id, _registerComponent(id, text('v3')));
      expect(container.innerHTML).toBe('<p>v3</p>');
    });

    it('asks for a reload when a mounted component has a fragment root', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const id = 'test::FragmentFirst';
      const V1 = _registerComponent(id, () => {
        const frag = document.createDocumentFragment();
        frag.append(text('a')(), text('b')());
        return frag;
      });
      container.appendChild(_createComponent(V1, {}));
      _hotReplace(id, _registerComponent(id, text('v2')));
      _hotReplace(id, _registerComponent(id, text('v3')));
      expect(container.textContent).toBe('ab');
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn.mock.calls[0]![0]).toContain('Reload the page');
    });

    // These keep the rendered node so they can swap or remove it later.
    type Holder = [string, (Child: any, on: () => boolean) => () => Node];
    const off = () => text('off')();
    const holders: Holder[] = [
      ['Dynamic', (Child, on) => {
        const Off = off;
        return () => _createComponent(Dynamic as any, { get component() { return on() ? Child : Off; } });
      }],
      ['transition()', (Child, on) => () => transition(on, () => _createComponent(Child, {}), off)],
      ['transitionGroup()', (Child, on) => () =>
        transitionGroup(() => (on() ? [1] : []), () => _createComponent(Child, {}), off)],
      ['ErrorBoundary', (Child, on) => () =>
        _createComponent(ErrorBoundary as any, {
          fallback: off,
          get children() {
            renderEffect(() => { if (!on()) throw new Error('off'); });
            return _createComponent(Child, {});
          },
        })],
    ];
    it.each(holders)('is removed by %s after an update', (name, make) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const id = `test::Holder ${name}`;
      const Child = _registerComponent(id, text('v1'));
      const [on, setOn] = signal(true);
      const scope = createScope(() => {
        container.appendChild(make(Child, on)());
      });
      flushSync();
      expect(container.textContent).toBe('v1');
      _hotReplace(id, _registerComponent(id, text('v2')));
      expect(container.textContent).toBe('v2');
      setOn(false);
      flushSync();
      expect(container.textContent).toBe('off');
      scope.dispose();
    });

    it.each([
      ['control flow', (on: () => boolean, Child: any) => show(on, () => _createComponent(Child, {}), off)],
      ['nested control flow', (on: () => boolean, Child: any) =>
        show(() => true, () => show(on, () => _createComponent(Child, {}), off))],
    ])('updates a component whose root is %s that has swapped', (name, root) => {
      const id = `test::SwappedRoot ${name}`;
      const [outer, setOuter] = signal(true);
      const [on, setOn] = signal(true);
      const disposed: string[] = [];
      const component = (version: string) => () => {
        onCleanup(() => disposed.push(version));
        return root(on, text(version));
      };
      const Root = _registerComponent(id, component('v1'));
      const dispose = render(() => show(outer, () => _createComponent(Root, {}), () => text('gone')()), container);
      const expectText = (expected: string) => {
        flushSync();
        expect(container.textContent).toBe(expected);
      };
      setOn(false);
      expectText('off');
      setOn(true);
      expectText('v1');
      for (const version of ['v2', 'v3']) {
        _hotReplace(id, _registerComponent(id, component(version)));
        expectText(version);
        setOn(false);
        expectText('off');
        setOn(true);
        expectText(version);
      }
      expect(disposed).toEqual(['v1', 'v2']);
      setOuter(false);
      expectText('gone');
      expect(disposed).toEqual(['v1', 'v2', 'v3']);
      setOuter(true);
      expectText('v3');
      dispose();
    });

    it('updates a fragment root that control flow mounted', () => {
      const id = 'test::MountedFragment';
      const fragment = (...parts: string[]) => () => {
        const frag = document.createDocumentFragment();
        frag.append(...parts.map((part) => text(part)()));
        return frag;
      };
      const [on, setOn] = signal(true);
      const V1 = _registerComponent(id, fragment('a', 'b'));
      const dispose = render(() => show(on, () => _createComponent(V1, {}), off), container);
      _hotReplace(id, _registerComponent(id, fragment('c', 'd')));
      expect(container.textContent).toBe('cd');
      _hotReplace(id, _registerComponent(id, fragment('e')));
      expect(container.textContent).toBe('e');
      setOn(false);
      flushSync();
      expect(container.textContent).toBe('off');
      dispose();
    });

    it('mounts the updated version after a pending Suspense resolves', () => {
      const id = 'test::Suspended';
      const [loading, setLoading] = signal(true);
      const child = (version: string) => () => {
        let scope = getCurrentScope();
        while (scope && !scope.getContext(SUSPENSE_CONTEXT_KEY)) scope = scope.parent;
        (scope!.getContext(SUSPENSE_CONTEXT_KEY) as SuspenseBoundary).register(loading);
        return text(version)();
      };
      const Child = _registerComponent(id, child('v1'));
      const dispose = render(
        () => Suspense({
          fallback: document.createTextNode('loading'),
          children: () => _createComponent(Child, {}),
        }),
        container,
      );
      flushSync();
      expect(container.textContent).toBe('loading');
      _hotReplace(id, _registerComponent(id, child('v2')));
      expect(container.textContent).toBe('loading');
      setLoading(false);
      flushSync();
      expect(container.innerHTML).toBe('<p>v2</p>');
      dispose();
    });

    it('is removed when it was a lazy() fallback', async () => {
      const id = 'test::LazyFallback';
      const Fallback = _registerComponent(id, text('v1'));
      let resolve!: (mod: any) => void;
      const loaded = new Promise<any>((r) => { resolve = r; });
      const Lazy = lazy(() => loaded, { fallback: () => _createComponent(Fallback, {}) });
      container.appendChild(_createComponent(Lazy as any, {}));
      _hotReplace(id, _registerComponent(id, text('v2')));
      expect(container.textContent).toBe('v2');
      resolve({ default: text('page') });
      await new Promise((r) => setTimeout(r));
      expect(container.textContent).toBe('page');
    });

    it('is removed with its portal after an update', () => {
      const id = 'test::Portal';
      const Child = _registerComponent(id, text('v1'));
      const scope = createScope(() => {
        portal(() => _createComponent(Child, {}), container);
      });
      _hotReplace(id, _registerComponent(id, text('v2')));
      expect(container.textContent).toBe('v2');
      scope.dispose();
      expect(container.textContent).toBe('');
    });

    it('does not re-render an error node whose parent is already disposed', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const id = 'test::UnmountedError';
      const V1 = _registerComponent(id, text('v1'));
      const parent = createScope(() => {
        container.appendChild(_createComponent(V1, {}));
      });
      _hotReplace(id, _registerComponent(id, () => { throw new Error('typo'); }));
      expect(container.textContent).toContain('typo');
      parent.dispose();
      const next = vi.fn(text('v3'));
      _hotReplace(id, _registerComponent(id, next));
      expect(next).not.toHaveBeenCalled();
    });

    it('updates a component and a wrapper that share a root node', () => {
      const disposed: string[] = [];
      const Inner = _registerComponent('test::Inner', text('inner1'));
      const outer = (version: string) => () => {
        onCleanup(() => disposed.push(version));
        return _createComponent(Inner, {});
      };
      const Outer = _registerComponent('test::Outer', outer('outer1'));
      container.appendChild(_createComponent(Outer, {}));

      _hotReplace('test::Inner', _registerComponent('test::Inner', text('inner2')));
      expect(container.innerHTML).toBe('<p>inner2</p>');
      expect(disposed).toEqual([]);

      _hotReplace('test::Outer', _registerComponent('test::Outer', outer('outer2')));
      expect(container.innerHTML).toBe('<p>inner2</p>');
      expect(disposed).toEqual(['outer1']);
    });
  });
});
