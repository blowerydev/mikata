/**
 * Regression tests for the reactivity fixes from the architecture review:
 * effect error isolation, scope teardown, computed short-circuiting,
 * synchronous batch flushes, signal brand sharing and subscribe() edges.
 */
import { describe, it, expect, vi } from 'vitest';
import { signal, subscribe, isSignal } from '../src/signal';
import { effect, renderEffect } from '../src/effect';
import { computed } from '../src/computed';
import { batch } from '../src/utils';
import { flushSync } from '../src/scheduler';
import { createScope, createLazyScope, onCleanup, handleError, Scope } from '../src/scope';

describe('scheduler error isolation', () => {
  it('keeps running sibling effects after one throws', () => {
    const [s, set] = signal(0);
    let runs = 0;
    effect(() => {
      if (s() === 1) throw new Error('boom');
    });
    effect(() => {
      s();
      runs++;
    });

    set(1);
    expect(() => flushSync()).toThrow('boom');
    expect(runs).toBe(2);

    // Before the fix the queued sibling kept `_dirty = true` forever and
    // never ran again.
    set(2);
    flushSync();
    set(3);
    flushSync();
    expect(runs).toBe(4);
  });

  it('retries a throwing effect on the next change', () => {
    const [s, set] = signal(0);
    const seen: number[] = [];
    effect(() => {
      const v = s();
      if (v === 1) throw new Error('boom');
      seen.push(v);
    });
    set(1);
    expect(() => flushSync()).toThrow('boom');
    set(2);
    flushSync();
    expect(seen).toEqual([0, 2]);
  });

  it('routes scheduled effect errors to the nearest scope error handler', () => {
    const [s, set] = signal(0);
    const caught: unknown[] = [];
    const outer = createScope(() => {
      createScope(() => {
        effect(() => {
          if (s() === 1) throw new Error('inner');
        });
      });
    });
    outer.errorHandler = (err) => caught.push(err);

    set(1);
    expect(() => flushSync()).not.toThrow();
    expect(caught).toHaveLength(1);
    expect((caught[0] as Error).message).toBe('inner');
  });

  it('passes a handler’s own error to the next handler up', () => {
    const outer = new Scope(null);
    const inner = new Scope(outer);
    const seen: string[] = [];
    inner.errorHandler = () => {
      throw new Error('from-inner-handler');
    };
    outer.errorHandler = (err) => seen.push((err as Error).message);
    handleError(inner, new Error('original'));
    expect(seen).toEqual(['from-inner-handler']);
  });

  it('rethrows when no handler exists', () => {
    const scope = new Scope(null);
    expect(() => handleError(scope, new Error('lost'))).toThrow('lost');
  });

  it('runs every queued effect even when several throw', () => {
    const [s, set] = signal(0);
    let tail = 0;
    effect(() => {
      if (s()) throw new Error('first');
    });
    effect(() => {
      if (s()) throw new Error('second');
    });
    effect(() => {
      s();
      tail++;
    });
    const errors: unknown[] = [];
    set(1);
    // Capture the deferred rethrow of the second error. Patched only
    // around flushSync so the scheduler's own flush microtask is real.
    const original = globalThis.queueMicrotask;
    globalThis.queueMicrotask = ((cb: () => void) => {
      try {
        cb();
      } catch (err) {
        errors.push(err);
      }
    }) as typeof queueMicrotask;
    try {
      expect(() => flushSync()).toThrow('first');
    } finally {
      globalThis.queueMicrotask = original;
    }
    expect(tail).toBe(2);
    expect(errors.map((e) => (e as Error).message)).toEqual(['second']);
  });
});

describe('effect creation errors', () => {
  it('disposes an effect whose first run throws', () => {
    const [s, set] = signal(0);
    let runs = 0;
    expect(() =>
      effect(() => {
        runs++;
        s();
        throw new Error('setup');
      }),
    ).toThrow('setup');
    set(1);
    flushSync();
    expect(runs).toBe(1);
  });

  it('disposes effects created by a scope whose setup throws', () => {
    const [s, set] = signal(0);
    let runs = 0;
    const cleanup = vi.fn();
    expect(() =>
      createScope(() => {
        effect(() => {
          s();
          runs++;
        });
        onCleanup(cleanup);
        throw new Error('setup');
      }),
    ).toThrow('setup');
    expect(cleanup).toHaveBeenCalledTimes(1);
    set(1);
    flushSync();
    expect(runs).toBe(1);
  });

  it('disposes a lazy scope whose setup throws', () => {
    const [s, set] = signal(0);
    let runs = 0;
    expect(() =>
      createLazyScope(() => {
        renderEffect(() => {
          s();
          runs++;
        });
        throw new Error('setup');
      }),
    ).toThrow('setup');
    set(1);
    flushSync();
    expect(runs).toBe(1);
  });
});

describe('scope disposal', () => {
  it('runs every cleanup even when one throws, then rethrows the first error', () => {
    const calls: string[] = [];
    const scope = createScope(() => {
      onCleanup(() => {
        calls.push('a');
        throw new Error('a failed');
      });
      onCleanup(() => {
        calls.push('b');
        throw new Error('b failed');
      });
      onCleanup(() => calls.push('c'));
    });
    expect(() => scope.dispose()).toThrow('a failed');
    expect(calls).toEqual(['a', 'b', 'c']);
    expect(scope.disposed).toBe(true);
  });

  it('keeps disposing sibling children when a child throws', () => {
    const calls: string[] = [];
    const parent = createScope(() => {
      createScope(() => onCleanup(() => {
        throw new Error('child');
      }));
      createScope(() => onCleanup(() => calls.push('sibling')));
    });
    expect(() => parent.dispose()).toThrow('child');
    expect(calls).toEqual(['sibling']);
  });

  it('detaches self-disposed children and preserves disposal order', () => {
    const order: number[] = [];
    const children: Scope[] = [];
    const parent = createScope(() => {
      for (let i = 0; i < 100; i++) {
        children.push(createScope(() => onCleanup(() => order.push(i))));
      }
    });
    // Dispose every even child individually: enough holes to compact.
    for (let i = 0; i < 100; i += 2) children[i]!.dispose();
    expect(order).toEqual(Array.from({ length: 50 }, (_, i) => i * 2));
    expect(parent.children.filter(Boolean)).toHaveLength(50);
    expect(parent.children.length).toBeLessThan(100);

    order.length = 0;
    parent.dispose();
    expect(order).toEqual(Array.from({ length: 50 }, (_, i) => i * 2 + 1));
  });

  it('detaches thousands of children in linear time', () => {
    const children: Scope[] = [];
    const parent = createScope(() => {
      for (let i = 0; i < 20000; i++) children.push(createScope(() => {}));
    });
    const start = performance.now();
    for (const child of children) child.dispose();
    const elapsed = performance.now() - start;
    expect(parent.children.filter(Boolean)).toHaveLength(0);
    // indexOf + splice took seconds here; the O(1) detach takes ~ms.
    expect(elapsed).toBeLessThan(500);
  });
});

describe('computed short-circuit', () => {
  it('does not recompute downstream when an upstream computed is unchanged', () => {
    const [n, setN] = signal(1);
    const parity = computed(() => n() % 2);
    const label = vi.fn(() => (parity() ? 'odd' : 'even'));
    const shout = computed(label);
    const seen: string[] = [];
    effect(() => {
      seen.push(shout());
    });
    expect(label).toHaveBeenCalledTimes(1);

    setN(3); // parity stays 1
    flushSync();
    expect(label).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(['odd']);

    setN(4);
    flushSync();
    expect(label).toHaveBeenCalledTimes(2);
    expect(seen).toEqual(['odd', 'even']);
  });

  it('short-circuits on untracked reads too', () => {
    const [n, setN] = signal(2);
    const positive = computed(() => n() > 0);
    const fn = vi.fn(() => (positive() ? 'yes' : 'no'));
    const text = computed(fn);
    expect(text()).toBe('yes');
    setN(5);
    expect(text()).toBe('yes');
    expect(fn).toHaveBeenCalledTimes(1);
    setN(-1);
    expect(text()).toBe('no');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('still recomputes after a direct signal source changes', () => {
    const [a, setA] = signal(1);
    const double = computed(() => a() * 2);
    expect(double()).toBe(2);
    setA(2);
    expect(double()).toBe(4);
  });
});

describe('batch()', () => {
  it('flushes synchronously when the outermost batch ends', () => {
    const [a, setA] = signal(0);
    const [b, setB] = signal(0);
    const fn = vi.fn();
    effect(() => {
      fn(a() + b());
    });
    batch(() => {
      setA(1);
      batch(() => setB(1));
      expect(fn).toHaveBeenCalledTimes(1);
    });
    // No flushSync(): the batch applied its effects already.
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith(2);
  });
});

describe('signal brand and subscribe()', () => {
  it('recognises computed getters as signals', () => {
    expect(isSignal(computed(() => 1))).toBe(true);
    expect(isSignal(signal(1)[0])).toBe(true);
    expect(isSignal(() => 1)).toBe(false);
  });

  it('uses a registry symbol so duplicate package copies agree', () => {
    const getter = computed(() => 1) as unknown as Record<symbol, unknown>;
    expect(getter[Symbol.for('mikata:signal')]).toBe(true);
  });

  it('keeps effects and listeners on one signal consistent across disposals', () => {
    const [s, set] = signal(0);
    const listenerValues: number[] = [];
    const effectValues: number[] = [];
    const stopA = subscribe(s, (v) => listenerValues.push(v));
    const stopEffect = effect(() => {
      effectValues.push(s());
    });
    const stopB = subscribe(s, (v) => listenerValues.push(v * 10));

    stopA();
    set(1);
    flushSync();
    expect(listenerValues).toEqual([0, 0, 10]);
    expect(effectValues).toEqual([0, 1]);

    stopEffect();
    set(2);
    flushSync();
    expect(listenerValues).toEqual([0, 0, 10, 20]);
    expect(effectValues).toEqual([0, 1]);

    stopB();
    set(3);
    flushSync();
    expect(listenerValues).toEqual([0, 0, 10, 20]);
  });

  it('skips a listener unsubscribed by an earlier listener in the same write', () => {
    const [s, set] = signal(0);
    const calls: string[] = [];
    let stopSecond = (): void => {};
    subscribe(s, (v) => {
      if (v === 1) stopSecond();
      calls.push(`first:${v}`);
    });
    stopSecond = subscribe(s, (v) => calls.push(`second:${v}`));
    set(1);
    expect(calls).toEqual(['first:0', 'second:0', 'first:1']);
  });

  it('notifies thousands of subscribers in linear time', () => {
    const [s, set] = signal(0);
    let hits = 0;
    for (let i = 0; i < 20000; i++) subscribe(s, () => hits++);
    hits = 0;
    const start = performance.now();
    set(1);
    const elapsed = performance.now() - start;
    expect(hits).toBe(20000);
    expect(elapsed).toBeLessThan(500);
  });
});

describe('computed error propagation', () => {
  it('keeps rethrowing through a downstream computed while the source errors', () => {
    const [n, setN] = signal(1);
    const upstream = computed(() => {
      if (n() > 1) throw new Error('bad');
      return n();
    });
    const downstream = computed(() => upstream() * 10);
    expect(downstream()).toBe(10);

    setN(2);
    expect(() => downstream()).toThrow('bad');
    // Second read must not fall back to the pre-error value.
    expect(() => downstream()).toThrow('bad');
  });

  it('recovers when the source returns to its pre-error value', () => {
    const [n, setN] = signal(1);
    const upstream = computed(() => {
      if (n() > 1) throw new Error('bad');
      return 'ok';
    });
    const downstream = computed(() => upstream() + '!');
    expect(downstream()).toBe('ok!');
    setN(2);
    expect(() => downstream()).toThrow('bad');
    setN(0);
    expect(downstream()).toBe('ok!');
  });
});

describe('createSelector ownership', () => {
  it('stops watching the source once its owning scope is disposed', async () => {
    const { createSelector } = await import('../src/selector');
    const [selected, setSelected] = signal(1);
    let sourceReads = 0;
    const scope = createScope(() => {
      createSelector(() => {
        sourceReads++;
        return selected();
      });
    });
    expect(sourceReads).toBe(1);
    scope.dispose();
    setSelected(2);
    flushSync();
    expect(sourceReads).toBe(1);
  });

  it('flips selection before user effects queued in the same flush run', async () => {
    const { createSelector } = await import('../src/selector');
    const [selected, setSelected] = signal(1);
    let dom = 'none';
    const seen: string[] = [];
    // Subscribes to `selected` ahead of the selector watcher, so it is
    // queued first; it must still observe the updated DOM.
    effect(() => {
      selected();
      seen.push(dom);
    });
    const isSelected = createSelector(selected);
    renderEffect(() => {
      dom = isSelected(2) ? 'row 2 selected' : 'none';
    });
    setSelected(2);
    flushSync();
    expect(seen).toEqual(['none', 'row 2 selected']);
  });
});
