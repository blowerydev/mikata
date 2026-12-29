/**
 * Effect ownership: what an effect run creates (nested effects, child
 * scopes, onCleanup callbacks) belongs to that run and is torn down
 * before the next run and on disposal.
 */
import { describe, it, expect } from 'vitest';
import { signal } from '../src/signal';
import { effect, renderEffect } from '../src/effect';
import { flushSync } from '../src/scheduler';
import { createSelector } from '../src/selector';
import {
  createScope,
  createRoot,
  getCurrentScope,
  onCleanup,
  onError,
  runWithOwner,
  type Scope,
} from '../src/scope';
import { reactive } from '../src/reactive';
import { getPropertySubscribers } from '../src/tracking';

describe('effect run scope', () => {
  it('runs onCleanup registered in an effect before each re-run', () => {
    const [tick, setTick] = signal(0);
    const log: string[] = [];
    let scope!: Scope;
    scope = createScope(() => {
      effect(() => {
        const n = tick();
        log.push(`run ${n}`);
        onCleanup(() => log.push(`cleanup ${n}`));
      });
    });

    setTick(1);
    flushSync();
    setTick(2);
    flushSync();
    expect(log).toEqual(['run 0', 'cleanup 0', 'run 1', 'cleanup 1', 'run 2']);
    expect(scope.cleanups).toHaveLength(0);

    scope.dispose();
    expect(log.at(-1)).toBe('cleanup 2');
  });

  it('disposes nested effects created by the previous run', () => {
    const [outer, setOuter] = signal(0);
    const [inner, setInner] = signal(0);
    let innerRuns = 0;
    createScope(() => {
      effect(() => {
        outer();
        effect(() => {
          inner();
          innerRuns++;
        });
      });
    });

    for (let i = 1; i <= 100; i++) {
      setOuter(i);
      flushSync();
    }
    innerRuns = 0;
    setInner(1);
    flushSync();
    // Only the effect from the latest outer run is alive.
    expect(innerRuns).toBe(1);
  });

  it('does not allocate a run scope for effects that register nothing', () => {
    const [value, setValue] = signal(0);
    let scope!: Scope;
    scope = createScope(() => {
      for (let i = 0; i < 10; i++) renderEffect(() => { value(); });
    });
    setValue(1);
    flushSync();
    const effects = scope.children as unknown as Array<{ _runScope: Scope | null }>;
    expect(effects).toHaveLength(10);
    for (const node of effects) expect(node._runScope).toBeNull();
  });

  it('hands a static render effect\'s children to the owner', () => {
    const [value, setValue] = signal(0);
    let runs = 0;
    const scope = createScope(() => {
      // Tracks nothing, so the outer effect is dropped after its first run.
      renderEffect(() => {
        effect(() => {
          value();
          runs++;
        });
      });
    });
    setValue(1);
    flushSync();
    expect(runs).toBe(2);

    scope.dispose();
    setValue(2);
    flushSync();
    expect(runs).toBe(2);
  });

  it('resolves context and owner through the run scope', () => {
    const key = Symbol('ctx');
    const [tick, setTick] = signal(0);
    const seen: unknown[] = [];
    createScope(() => {
      getCurrentScope()!.setContext(key, 'owner value');
      effect(() => {
        tick();
        let scope = getCurrentScope();
        while (scope && !scope.hasContext(key)) scope = scope.parent;
        seen.push(scope?.getContext(key));
      });
    });
    setTick(1);
    flushSync();
    expect(seen).toEqual(['owner value', 'owner value']);
  });

  it('runWithOwner keeps work alive across re-runs', () => {
    const [tick, setTick] = signal(0);
    const [inner, setInner] = signal(0);
    let innerRuns = 0;
    let owner!: Scope;
    createScope(() => {
      owner = getCurrentScope()!;
      let created = false;
      effect(() => {
        tick();
        if (created) return;
        created = true;
        runWithOwner(owner, () => {
          effect(() => {
            inner();
            innerRuns++;
          });
        });
      });
    });
    setTick(1);
    flushSync();
    innerRuns = 0;
    setInner(1);
    flushSync();
    expect(innerRuns).toBe(1);
  });
});

describe('manual effect disposal', () => {
  it('detaches the effect from its owner scope', () => {
    const [value] = signal(0);
    const scope = createScope(() => {
      for (let i = 0; i < 1000; i++) {
        const dispose = effect(() => { value(); });
        dispose();
      }
    });
    expect(scope.children.filter(Boolean)).toHaveLength(0);
    // Holes are compacted rather than accumulating.
    expect(scope.children.length).toBeLessThan(32);
  });
});

describe('createSelector with rotating keys', () => {
  it('keeps selection correct while buckets for disposed rows are swept', () => {
    const [selected, setSelected] = signal<number | null>(null);
    const isSelected = createSelector(selected);
    const states = new Map<number, boolean>();

    // Mount 25 "rows" per page across 400 pages: 10k distinct keys.
    for (let page = 0; page < 400; page++) {
      const scope = createScope(() => {
        for (let i = 0; i < 25; i++) {
          const key = page * 25 + i;
          renderEffect(() => { states.set(key, isSelected(key)); });
        }
      });
      setSelected(page * 25 + 3);
      flushSync();
      expect(states.get(page * 25 + 3)).toBe(true);
      expect(states.get(page * 25 + 4)).toBe(false);
      scope.dispose();
    }
  });

  it('cleans up reactive proxy property deps on re-run and disposal', () => {
    const raw = { active: 'a' };
    const state = reactive(raw);
    const scope = createScope(() => {
      const isSelected = createSelector(() => state.active);
      renderEffect(() => {
        isSelected('a');
      });
    });

    expect(getPropertySubscribers(raw, 'active')?.size).toBe(1);
    state.active = 'b';
    flushSync();
    expect(getPropertySubscribers(raw, 'active')?.size).toBe(1);

    scope.dispose();
    expect(getPropertySubscribers(raw, 'active')).toBeUndefined();
  });
});

describe('createRoot and onError', () => {
  it('createRoot returns the callback result and provides a dispose handle', () => {
    const [n, setN] = signal(0);
    const seen: number[] = [];
    const { value, dispose } = createRoot((d) => {
      effect(() => { seen.push(n()); });
      return { value: 42, dispose: d };
    });
    expect(value).toBe(42);
    setN(1);
    flushSync();
    expect(seen).toEqual([0, 1]);

    dispose();
    setN(2);
    flushSync();
    expect(seen).toEqual([0, 1]);
  });

  it('onError catches descendant effect errors and chains rethrows', () => {
    const [boom, setBoom] = signal(false);
    const caught: string[] = [];

    const scope = createScope(() => {
      onError((err) => {
        caught.push(`outer:${(err as Error).message}`);
      });
      createScope(() => {
        onError((err) => {
          caught.push(`inner:${(err as Error).message}`);
          throw new Error('wrapped');
        });
        effect(() => {
          if (boom()) throw new Error('kaboom');
        });
      });
    });

    setBoom(true);
    flushSync();
    expect(caught).toEqual(['inner:kaboom', 'outer:wrapped']);
    scope.dispose();
  });
});
