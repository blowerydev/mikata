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

describe('effect ownership in control flow', () => {
  it('keeps reused each() rows live across list updates', () => {
    const [items, setItems] = signal(['a', 'b']);
    const [suffix, setSuffix] = signal('!');
    const cleanups: string[] = [];
    const host = document.createElement('div');
    const dispose = render(() => {
      const ul = document.createElement('ul');
      _insert(ul, () => each(items, (item) => {
        const li = document.createElement('li');
        onCleanup(() => cleanups.push(item));
        effect(() => { li.textContent = item + suffix(); });
        return li;
      }));
      return ul;
    }, host);

    setItems(['a', 'b', 'c']);
    flushSync();
    expect(cleanups).toEqual([]);
    setSuffix('?');
    flushSync();
    expect(host.textContent).toBe('a?b?c?');

    setItems(['c']);
    flushSync();
    expect(cleanups.sort()).toEqual(['a', 'b']);
    dispose();
    expect(cleanups.sort()).toEqual(['a', 'b', 'c']);
  });

  it('keeps a show() branch live when the effect re-runs without swapping', () => {
    const [list, setList] = signal([1]);
    const [label, setLabel] = signal('x');
    let cleanups = 0;
    const host = document.createElement('div');
    const dispose = render(() => {
      const div = document.createElement('div');
      _insert(div, () => show(() => list().length > 0, () => {
        const el = span('');
        onCleanup(() => cleanups++);
        effect(() => { el.textContent = label(); });
        return el;
      }));
      return div;
    }, host);

    setList([1, 2]);
    flushSync();
    setLabel('y');
    flushSync();
    expect(cleanups).toBe(0);
    expect(host.textContent).toBe('y');
    dispose();
    expect(cleanups).toBe(1);
  });

  it('disposes what a re-running _insert replaced', () => {
    const [n, setN] = signal(0);
    const live = new Set<number>();
    const host = document.createElement('div');
    const dispose = render(() => {
      const div = document.createElement('div');
      _insert(div, () => {
        const value = n();
        return _createComponent(() => {
          live.add(value);
          onCleanup(() => live.delete(value));
          return span(String(value));
        }, {});
      });
      return div;
    }, host);

    for (let i = 1; i <= 5; i++) {
      setN(i);
      flushSync();
    }
    expect([...live]).toEqual([5]);
    dispose();
    expect(live.size).toBe(0);
  });
});

describe('each() reconciliation', () => {
  it('matches the list after random edits, reusing rows by key', () => {
    let seed = 42;
    const random = (n: number): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    let nextId = 0;
    const make = (): { id: number } => ({ id: nextId++ });
    const [items, setItems] = signal(Array.from({ length: 20 }, make));
    const live = new Set<number>();
    const nodes = new Map<number, Node>();
    const indexes = new Map<number, () => number>();
    const host = document.createElement('div');
    const dispose = render(() => {
      const ul = document.createElement('ul');
      ul.appendChild(document.createElement('header'));
      _insert(ul, () => each(items, (item, index) => {
        const li = span(String(item.id));
        live.add(item.id);
        nodes.set(item.id, li);
        indexes.set(item.id, index);
        onCleanup(() => live.delete(item.id));
        return li;
      }, { key: (item) => item.id }));
      ul.appendChild(document.createElement('footer'));
      return ul;
    }, host);

    for (let step = 0; step < 500; step++) {
      const next = [...items()];
      const op = random(6);
      if (op === 0) next.push(make());
      else if (op === 1) next.unshift(make());
      else if (op === 2 && next.length) next.splice(random(next.length), 1);
      else if (op === 3 && next.length > 1) {
        const a = random(next.length), b = random(next.length);
        [next[a], next[b]] = [next[b]!, next[a]!];
      } else if (op === 4) next.splice(random(next.length + 1), 0, make(), make());
      else if (op === 5 && next.length) next.reverse();
      const before = new Map(nodes);
      setItems(next);
      flushSync();

      const rendered = [...host.querySelectorAll('span')].map((el) => Number(el.textContent));
      expect(rendered).toEqual(next.map((item) => item.id));
      expect([...live].sort((a, b) => a - b)).toEqual(next.map((item) => item.id).sort((a, b) => a - b));
      next.forEach((item, i) => {
        if (before.has(item.id)) expect(nodes.get(item.id)).toBe(before.get(item.id));
        expect(indexes.get(item.id)!()).toBe(i);
      });
    }
    dispose();
    expect(live.size).toBe(0);
    // 500 reconcile steps take ~5s in jsdom once the full suite runs in
    // parallel, right at vitest's default timeout.
  }, 30_000);
});

describe('switchMatch() case lookup', () => {
  it('ignores Object.prototype keys and uses default', () => {
    const [value] = signal<string>('toString');
    const host = document.createElement('div');
    const dispose = render(() => {
      const root = document.createElement('div');
      root.appendChild(
        switchMatch(value, { default: () => text('fallback') } as never),
      );
      return root;
    }, host);
    expect(host.textContent).toBe('fallback');
    dispose();
  });
});
