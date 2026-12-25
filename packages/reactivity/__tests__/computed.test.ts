import { describe, it, expect, vi } from 'vitest';
import { signal } from '../src/signal';
import { computed } from '../src/computed';
import { effect } from '../src/effect';
import { flushSync } from '../src/scheduler';

describe('computed', () => {
  it('computes a derived value', () => {
    const [count] = signal(5);
    const doubled = computed(() => count() * 2);
    expect(doubled()).toBe(10);
  });

  it('updates when dependencies change', () => {
    const [count, setCount] = signal(5);
    const doubled = computed(() => count() * 2);

    expect(doubled()).toBe(10);
    setCount(10);
    expect(doubled()).toBe(20);
  });

  it('is lazy - does not recompute until read', () => {
    const fn = vi.fn();
    const [count, setCount] = signal(0);

    const doubled = computed(() => {
      fn();
      return count() * 2;
    });

    expect(fn).not.toHaveBeenCalled(); // not computed yet

    doubled(); // first read triggers computation
    expect(fn).toHaveBeenCalledTimes(1);

    doubled(); // cached - no recomputation
    expect(fn).toHaveBeenCalledTimes(1);

    setCount(1); // mark dirty
    expect(fn).toHaveBeenCalledTimes(1); // still lazy

    doubled(); // read triggers recomputation
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('caches value when dependencies have not changed', () => {
    const fn = vi.fn();
    const [count] = signal(5);
    const doubled = computed(() => {
      fn();
      return count() * 2;
    });

    doubled();
    doubled();
    doubled();
    expect(fn).toHaveBeenCalledTimes(1); // computed only once
  });

  it('works in chains (computed of computed)', () => {
    const [count, setCount] = signal(2);
    const doubled = computed(() => count() * 2);
    const quadrupled = computed(() => doubled() * 2);

    expect(quadrupled()).toBe(8);
    setCount(3);
    expect(quadrupled()).toBe(12);
  });

  it('triggers effects that depend on it', () => {
    const [count, setCount] = signal(0);
    const doubled = computed(() => count() * 2);
    const values: number[] = [];

    effect(() => {
      values.push(doubled());
    });

    expect(values).toEqual([0]);

    setCount(5);
    flushSync();
    expect(values).toEqual([0, 10]);
  });

  it('does not trigger effects when computed value is unchanged', () => {
    const [count, setCount] = signal(0);
    const isPositive = computed(() => count() > 0);
    const fn = vi.fn();

    effect(() => {
      isPositive();
      fn();
    });

    expect(fn).toHaveBeenCalledTimes(1);

    setCount(1); // isPositive changes: false -> true
    flushSync();
    expect(fn).toHaveBeenCalledTimes(2);

    setCount(2); // isPositive unchanged: true -> true
    flushSync();
    expect(fn).toHaveBeenCalledTimes(2); // no re-run
  });

  it('handles diamond dependency (A depends on B and C, both depend on D)', () => {
    const [source, setSource] = signal(1);
    const left = computed(() => source() * 2);
    const right = computed(() => source() * 3);
    const combined = computed(() => left() + right());
    const fn = vi.fn();

    effect(() => {
      combined();
      fn();
    });

    expect(fn).toHaveBeenCalledTimes(1);
    expect(combined()).toBe(5); // 2 + 3

    setSource(2);
    flushSync();
    expect(combined()).toBe(10); // 4 + 6
    expect(fn).toHaveBeenCalledTimes(2); // only once, not twice
  });

  it('re-throws cached error on repeated reads until a dependency changes', () => {
    const [n, setN] = signal(0);
    const risky = computed(() => {
      if (n() === 0) throw new Error('bad');
      return n() * 2;
    });

    expect(() => risky()).toThrow('bad');
    // Second read - must still throw (not silently return a stale value)
    expect(() => risky()).toThrow('bad');

    // Changing the dependency clears the error and returns the fresh value
    setN(5);
    expect(risky()).toBe(10);

    // And can throw again if the dependency flips back
    setN(0);
    expect(() => risky()).toThrow('bad');
  });

  it('only re-runs the body after a dependency change, not on every read after error', () => {
    const [n, setN] = signal(0);
    const calls = vi.fn(() => {
      if (n() === 0) throw new Error('bad');
      return n();
    });
    const c = computed(calls);

    expect(() => c()).toThrow();
    expect(calls).toHaveBeenCalledTimes(1);

    // Subsequent reads with no dep change should NOT re-run the body
    expect(() => c()).toThrow();
    expect(() => c()).toThrow();
    expect(calls).toHaveBeenCalledTimes(1);

    setN(3);
    expect(c()).toBe(3);
    expect(calls).toHaveBeenCalledTimes(2);
  });
});

describe('writes inside computed', () => {
  it('still warns after a nested computed was evaluated', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const [, setCount] = signal(0);
    const inner = computed(() => 1);
    const outer = computed(() => {
      const value = inner();
      setCount(value);
      return value;
    });
    outer();
    expect(warn).toHaveBeenCalledTimes(1);
    setCount(5);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
