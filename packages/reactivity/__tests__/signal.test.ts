import { describe, it, expect, vi } from 'vitest';
import { signal, subscribe, isSignal } from '../src/signal';
import { effect } from '../src/effect';
import { computed } from '../src/computed';
import { batch } from '../src/utils';
import { flushSync } from '../src/scheduler';

describe('signal', () => {
  it('returns a [getter, setter] tuple', () => {
    const [get, set] = signal(0);
    expect(typeof get).toBe('function');
    expect(typeof set).toBe('function');
  });

  it('getter returns the current value', () => {
    const [count] = signal(42);
    expect(count()).toBe(42);
  });

  it('setter updates the value', () => {
    const [count, setCount] = signal(0);
    setCount(5);
    expect(count()).toBe(5);
  });

  it('setter accepts an updater function', () => {
    const [count, setCount] = signal(10);
    setCount((prev) => prev + 5);
    expect(count()).toBe(15);
  });

  it('does not notify when value is unchanged (Object.is)', () => {
    const fn = vi.fn();
    const [count, setCount] = signal(0);
    effect(() => {
      count();
      fn();
    });
    expect(fn).toHaveBeenCalledTimes(1);

    setCount(0); // same value
    flushSync();
    expect(fn).toHaveBeenCalledTimes(1); // no re-run
  });

  it('handles NaN correctly (NaN === NaN via Object.is)', () => {
    const fn = vi.fn();
    const [val, setVal] = signal(NaN);
    effect(() => {
      val();
      fn();
    });
    expect(fn).toHaveBeenCalledTimes(1);

    setVal(NaN);
    flushSync();
    expect(fn).toHaveBeenCalledTimes(1); // NaN is Object.is-equal to NaN
  });

  it('works with various types', () => {
    const [str] = signal('hello');
    expect(str()).toBe('hello');

    const [bool] = signal(true);
    expect(bool()).toBe(true);

    const [obj] = signal({ x: 1 });
    expect(obj()).toEqual({ x: 1 });

    const [arr] = signal([1, 2, 3]);
    expect(arr()).toEqual([1, 2, 3]);

    const [nul] = signal(null);
    expect(nul()).toBe(null);
  });
});

describe('isSignal', () => {
  it('returns true for signal getters', () => {
    const [get] = signal(0);
    expect(isSignal(get)).toBe(true);
  });

  it('returns false for non-signals', () => {
    expect(isSignal(42)).toBe(false);
    expect(isSignal(() => 42)).toBe(false);
    expect(isSignal(null)).toBe(false);
    expect(isSignal(undefined)).toBe(false);
  });
});

describe('subscribe', () => {
  it('subscribes directly to signal values', () => {
    const values: number[] = [];
    const [count, setCount] = signal(0);
    const unsubscribe = subscribe(count, (value) => {
      values.push(value);
    });

    setCount(1);
    setCount(2);
    unsubscribe();
    setCount(3);

    expect(values).toEqual([0, 1, 2]);
  });

  it('continues notifying later subscribers when one unsubscribes during notification', () => {
    const values: string[] = [];
    const [count, setCount] = signal(0);
    let unsubscribeFirst = () => {};

    unsubscribeFirst = subscribe(count, (value) => {
      if (value === 1) unsubscribeFirst();
      values.push(`first:${value}`);
    });
    subscribe(count, (value) => {
      values.push(`second:${value}`);
    });

    values.length = 0;
    setCount(1);
    setCount(2);

    expect(values).toEqual(['first:1', 'second:1', 'second:2']);
  });

  it('requires a signal or computed getter', () => {
    expect(() => subscribe((() => 1) as any, () => {})).toThrow(/signal or computed getter/);
  });

  it('subscribes to computed getters without glitches in diamonds', () => {
    const [src, setSrc] = signal(1);
    const left = computed(() => src() * 2);
    const right = computed(() => src() * 3);
    const sum = computed(() => left() + right());
    const seen: number[] = [];

    const unsub = subscribe(sum, (v) => seen.push(v));
    setSrc(2);
    setSrc(3);
    unsub();
    setSrc(4);

    expect(seen).toEqual([5, 10, 15]);
  });

  it('does not re-notify computed subscribers when the computed value is unchanged', () => {
    const [n, setN] = signal(1);
    const positive = computed(() => n() > 0);
    const seen: boolean[] = [];

    const unsub = subscribe(positive, (v) => seen.push(v));
    setN(2);
    setN(3);
    setN(-1);
    unsub();

    expect(seen).toEqual([true, false]);
  });
});

describe('signal options & batch return value', () => {
  it('supports custom equals comparator and label via options object', () => {
    const [pt, setPt] = signal(
      { x: 1, y: 2 },
      { label: 'point', equals: (a, b) => a.x === b.x && a.y === b.y },
    );
    const fn = vi.fn();
    effect(() => {
      pt();
      fn();
    });
    expect(fn).toHaveBeenCalledTimes(1);

    setPt({ x: 1, y: 2 });
    flushSync();
    expect(fn).toHaveBeenCalledTimes(1);

    setPt({ x: 2, y: 2 });
    flushSync();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('supports equals: false to notify on every write', () => {
    const [tick, setTick] = signal(0, { equals: false });
    const fn = vi.fn();
    effect(() => {
      tick();
      fn();
    });
    setTick(0);
    flushSync();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('batch() returns the callback return value', () => {
    const [a, setA] = signal(1);
    const result = batch(() => {
      setA(10);
      return a() * 2;
    });
    expect(result).toBe(20);
  });

  it('handles re-entrant signal writes inside subscribe() in FIFO order', () => {
    const [a, setA] = signal(0);
    const [b, setB] = signal(0);
    const log: string[] = [];

    const unsubA1 = subscribe(a, (v) => {
      log.push(`a1:${v}`);
      if (v === 1) setB(10);
    });
    const unsubA2 = subscribe(a, (v) => {
      log.push(`a2:${v}`);
    });
    const unsubB = subscribe(b, (v) => {
      log.push(`b:${v}`);
    });

    log.length = 0;
    setA(1);
    expect(log).toEqual(['a1:1', 'a2:1', 'b:10']);

    unsubA1();
    unsubA2();
    unsubB();
  });

  it('handles wide fan-in computed with dynamic source removal (> 16 sources)', () => {
    const signals = Array.from({ length: 32 }, (_, i) => signal(i));
    const [limit, setLimit] = signal(32);
    const total = computed(() => {
      let sum = 0;
      const n = limit();
      for (let i = 0; i < n; i++) sum += signals[i]![0]();
      return sum;
    });

    expect(total()).toBe((31 * 32) / 2);
    signals[25]![1](100);
    expect(total()).toBe((31 * 32) / 2 - 25 + 100);

    setLimit(10);
    expect(total()).toBe((9 * 10) / 2);
    // Writing a dropped source should not change the computed value.
    signals[25]![1](200);
    expect(total()).toBe((9 * 10) / 2);
  });
});
