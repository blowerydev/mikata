/**
 * Regression tests for the runtime fixes from the architecture review:
 * untracked component/branch setup, show() swap rules, onMount after
 * dispose, each() bulk clear, and wrapper-free ErrorBoundary / Suspense.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  signal,
  effect,
  flushSync,
  onCleanup,
  getCurrentScope,
} from '@mikata/reactivity';
import {
  _insert,
  _createComponent,
  render,
  show,
  each,
  switchMatch,
  onMount,
  ErrorBoundary,
  Suspense,
  SUSPENSE_CONTEXT_KEY,
  type SuspenseBoundary,
} from '../src/index';

function text(value: string): Node {
  return document.createTextNode(value);
}

function span(value: string): HTMLElement {
  const el = document.createElement('span');
  el.textContent = value;
  return el;
}

describe('component setup is untracked', () => {
  it('does not remount a child that reads a signal during setup', () => {
    const [count, setCount] = signal(0);
    let setups = 0;
    function Child(): Node {
      setups++;
      const initial = count(); // setup-time read
      const el = span(`initial ${initial}`);
      return el;
    }
    const host = document.createElement('div');
    const dispose = render(() => {
      const root = document.createElement('section');
      _insert(root, () => _createComponent(Child, {}));
      return root;
    }, host);
    const first = host.querySelector('span');

    setCount(1);
    flushSync();
    setCount(2);
    flushSync();

    expect(setups).toBe(1);
    expect(host.querySelector('span')).toBe(first);
    expect(host.textContent).toBe('initial 0');
    dispose();
  });

  it('keeps child bindings reactive after the setup read is untracked', () => {
    const [count, setCount] = signal(0);
    function Child(): Node {
      const el = document.createElement('b');
      _insert(el, () => String(count()));
      return el;
    }
    const host = document.createElement('div');
    const dispose = render(() => _createComponent(Child, {}), host);
    setCount(5);
    flushSync();
    expect(host.textContent).toBe('5');
    dispose();
  });

  it('does not rebuild a show() branch that reads a signal during setup', () => {
    const [other, setOther] = signal(0);
    let renders = 0;
    const host = document.createElement('div');
    const dispose = render(() => {
      const root = document.createElement('div');
      root.appendChild(
        show(
          () => true,
          () => {
            renders++;
            other();
            return span('branch');
          },
        ),
      );
      return root;
    }, host);
    setOther(1);
    flushSync();
    setOther(2);
    flushSync();
    expect(renders).toBe(1);
    dispose();
  });

  it('does not re-run each() reconciliation when a row reads a signal during setup', () => {
    const [items] = signal([{ id: 1 }, { id: 2 }]);
    const [other, setOther] = signal(0);
    let listRuns = 0;
    let rowSetups = 0;
    const host = document.createElement('div');
    const dispose = render(() => {
      const ul = document.createElement('ul');
      ul.appendChild(
        each(
          () => {
            listRuns++;
            return items();
          },
          () => {
            rowSetups++;
            other();
            return document.createElement('li');
          },
        ),
      );
      return ul;
    }, host);
    setOther(1);
    flushSync();
    expect(listRuns).toBe(1);
    expect(rowSetups).toBe(2);
    dispose();
  });

  it('does not rebuild a switchMatch() case that reads a signal during setup', () => {
    const [other, setOther] = signal(0);
    let renders = 0;
    const host = document.createElement('div');
    const dispose = render(() => {
      const root = document.createElement('div');
      root.appendChild(
        switchMatch(() => 'a' as const, {
          a: () => {
            renders++;
            other();
            return span('a');
          },
        }),
      );
      return root;
    }, host);
    setOther(1);
    flushSync();
    expect(renders).toBe(1);
    dispose();
  });
});

describe('show() swap rules', () => {
  function mountShow<T>(
    when: () => T,
    renderFn: (v: NonNullable<T>) => Node,
    fallback?: () => Node,
  ): { host: HTMLElement; dispose: () => void } {
    const host = document.createElement('div');
    const dispose = render(() => {
      const root = document.createElement('div');
      root.appendChild(show(when as never, renderFn as never, fallback));
      return root;
    }, host);
    return { host, dispose };
  }

  it('keeps the branch mounted while a boolean condition stays true', () => {
    const [items, setItems] = signal([1]);
    const setup = vi.fn(() => span('has items'));
    const cleanup = vi.fn();
    const { host, dispose } = mountShow(
      () => items().length > 0,
      () => {
        onCleanup(cleanup);
        return setup();
      },
    );
    const first = host.querySelector('span');

    setItems([1, 2]);
    flushSync();
    setItems([1, 2, 3]);
    flushSync();

    expect(setup).toHaveBeenCalledTimes(1);
    expect(cleanup).not.toHaveBeenCalled();
    expect(host.querySelector('span')).toBe(first);
    dispose();
  });

  it('remounts when the truthy value itself changes', () => {
    const [user, setUser] = signal<{ name: string } | null>({ name: 'ada' });
    const { host, dispose } = mountShow(
      () => user(),
      (u) => span(u.name),
    );
    expect(host.textContent).toBe('ada');
    setUser({ name: 'grace' });
    flushSync();
    expect(host.textContent).toBe('grace');
    dispose();
  });

  it('keeps the fallback mounted across falsy-to-falsy changes', () => {
    const [value, setValue] = signal<number | string>(0);
    const fallback = vi.fn(() => span('empty'));
    const { host, dispose } = mountShow(() => value(), () => span('full'), fallback);
    setValue('');
    flushSync();
    expect(fallback).toHaveBeenCalledTimes(1);
    setValue(1);
    flushSync();
    expect(host.textContent).toBe('full');
    dispose();
  });
});

describe('onMount', () => {
  it('skips the callback when the component is disposed before it fires', async () => {
    const mounted = vi.fn();
    const host = document.createElement('div');
    function Child(): Node {
      onMount(mounted);
      return span('x');
    }
    const dispose = render(() => _createComponent(Child, {}), host);
    dispose();
    await Promise.resolve();
    await Promise.resolve();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('still fires for a live component', async () => {
    const mounted = vi.fn();
    const host = document.createElement('div');
    const dispose = render(() => {
      onMount(mounted);
      return span('x');
    }, host);
    await Promise.resolve();
    expect(mounted).toHaveBeenCalledTimes(1);
    dispose();
  });
});

describe('each() clearing', () => {
  it('bulk-clears rows that own the parent and still runs row cleanups', () => {
    const [items, setItems] = signal([1, 2, 3, 4]);
    const cleanups: number[] = [];
    const host = document.createElement('div');
    let ul!: HTMLElement;
    const dispose = render(() => {
      ul = document.createElement('ul');
      ul.appendChild(
        each(items, (n) => {
          onCleanup(() => cleanups.push(n));
          return span(String(n));
        }),
      );
      return ul;
    }, host);
    const removeChild = vi.spyOn(ul, 'removeChild');

    setItems([]);
    flushSync();

    expect(ul.querySelectorAll('span')).toHaveLength(0);
    expect(removeChild).not.toHaveBeenCalled();
    expect(cleanups.sort()).toEqual([1, 2, 3, 4]);

    // The marker survived, so the list can repopulate.
    setItems([7]);
    flushSync();
    expect(ul.textContent).toBe('7');
    dispose();
  });

  it('removes rows one by one when the parent has other children', () => {
    const [items, setItems] = signal([1, 2]);
    const host = document.createElement('div');
    const dispose = render(() => {
      const ul = document.createElement('ul');
      ul.appendChild(span('header'));
      ul.appendChild(each(items, (n) => span(String(n))));
      ul.appendChild(span('footer'));
      return ul;
    }, host);
    setItems([]);
    flushSync();
    expect(host.textContent).toBe('headerfooter');
    setItems([3]);
    flushSync();
    expect(host.textContent).toBe('header3footer');
    dispose();
  });

  it('shows the fallback after clearing', () => {
    const [items, setItems] = signal([1, 2, 3]);
    const host = document.createElement('div');
    const dispose = render(() => {
      const ul = document.createElement('ul');
      ul.appendChild(each(items, (n) => span(String(n)), () => span('none')));
      return ul;
    }, host);
    setItems([]);
    flushSync();
    expect(host.textContent).toBe('none');
    dispose();
  });
});

describe('ErrorBoundary', () => {
  function Thrower(): Node {
    throw new Error('setup failed');
  }

  it('renders children without a wrapper element', () => {
    const host = document.createElement('div');
    const dispose = render(
      () =>
        _createComponent(ErrorBoundary as never, {
          fallback: () => text('err'),
          get children() {
            return span('ok');
          },
        }),
      host,
    );
    expect(host.innerHTML).toBe('<span>ok</span>');
    dispose();
  });

  it('shows the fallback when a child throws during setup', () => {
    const host = document.createElement('div');
    const dispose = render(
      () =>
        _createComponent(ErrorBoundary as never, {
          fallback: (err: Error) => span(`caught: ${err.message}`),
          get children() {
            return _createComponent(Thrower, {});
          },
        }),
      host,
    );
    expect(host.textContent).toBe('caught: setup failed');
    dispose();
  });

  it('shows the fallback when an effect inside the children throws after mount', () => {
    const [value, setValue] = signal(0);
    const host = document.createElement('div');
    function Risky(): Node {
      const el = span('fine');
      effect(() => {
        if (value() === 1) throw new Error('runtime failure');
      });
      return el;
    }
    const dispose = render(
      () =>
        _createComponent(ErrorBoundary as never, {
          fallback: (err: Error) => span(`caught: ${err.message}`),
          get children() {
            return _createComponent(Risky, {});
          },
        }),
      host,
    );
    expect(host.textContent).toBe('fine');

    setValue(1);
    expect(() => flushSync()).not.toThrow();
    expect(host.textContent).toBe('caught: runtime failure');
    dispose();
  });

  it('reset() disposes the fallback and renders the children again', () => {
    let shouldThrow = true;
    let reset!: () => void;
    const fallbackCleanup = vi.fn();
    function Flaky(): Node {
      if (shouldThrow) throw new Error('flaky');
      return span('recovered');
    }
    const host = document.createElement('div');
    const dispose = render(
      () =>
        _createComponent(ErrorBoundary as never, {
          fallback: (_err: Error, r: () => void) => {
            reset = r;
            onCleanup(fallbackCleanup);
            return span('failed');
          },
          get children() {
            return _createComponent(Flaky, {});
          },
        }),
      host,
    );
    expect(host.textContent).toBe('failed');
    shouldThrow = false;
    reset();
    flushSync();
    expect(host.textContent).toBe('recovered');
    expect(fallbackCleanup).toHaveBeenCalledTimes(1);
    dispose();
  });

  it('passes a throwing fallback to an outer boundary', () => {
    const host = document.createElement('div');
    const dispose = render(
      () =>
        _createComponent(ErrorBoundary as never, {
          fallback: (err: Error) => span(`outer: ${err.message}`),
          get children() {
            return _createComponent(ErrorBoundary as never, {
              fallback: () => {
                throw new Error('fallback broke');
              },
              get children() {
                return _createComponent(Thrower, {});
              },
            });
          },
        }),
      host,
    );
    expect(host.textContent).toBe('outer: fallback broke');
    dispose();
  });

  it('disposes effects of children that failed during setup', () => {
    const [value, setValue] = signal(0);
    let runs = 0;
    function HalfBuilt(): Node {
      effect(() => {
        value();
        runs++;
      });
      throw new Error('after effect');
    }
    const host = document.createElement('div');
    const dispose = render(
      () =>
        _createComponent(ErrorBoundary as never, {
          fallback: () => span('failed'),
          get children() {
            return _createComponent(HalfBuilt, {});
          },
        }),
      host,
    );
    setValue(1);
    flushSync();
    expect(runs).toBe(1);
    dispose();
  });
});

describe('Suspense', () => {
  function register(isLoading: () => boolean): void {
    let scope = getCurrentScope();
    while (scope) {
      const boundary = scope.getContext(SUSPENSE_CONTEXT_KEY) as SuspenseBoundary | undefined;
      if (boundary) {
        boundary.register(isLoading as never);
        return;
      }
      scope = scope.parent;
    }
  }

  it('swaps fallback for children in place, with no wrapper element', () => {
    const [loading, setLoading] = signal(true);
    const host = document.createElement('div');
    const dispose = render(
      () =>
        Suspense({
          fallback: () => span('loading'),
          children: () => {
            register(loading);
            return span('ready');
          },
        }),
      host,
    );
    expect(host.innerHTML).toBe('<span>loading</span>');
    setLoading(false);
    flushSync();
    expect(host.innerHTML).toBe('<span>ready</span>');
    dispose();
  });

  it('disposes the fallback scope once children are shown', () => {
    const [loading, setLoading] = signal(true);
    const cleanup = vi.fn();
    const host = document.createElement('div');
    const dispose = render(
      () =>
        Suspense({
          fallback: () => {
            onCleanup(cleanup);
            return span('loading');
          },
          children: () => {
            register(loading);
            return span('ready');
          },
        }),
      host,
    );
    setLoading(false);
    flushSync();
    expect(cleanup).toHaveBeenCalledTimes(1);
    dispose();
  });

  it('disposes children with the boundary', () => {
    const cleanup = vi.fn();
    const host = document.createElement('div');
    const dispose = render(
      () =>
        Suspense({
          fallback: () => span('loading'),
          children: () => {
            onCleanup(cleanup);
            return span('ready');
          },
        }),
      host,
    );
    dispose();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
