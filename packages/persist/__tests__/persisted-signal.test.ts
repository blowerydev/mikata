import { describe, it, expect, beforeEach, onTestFinished, vi } from 'vitest';
import { effect, flushSync, createScope, signal } from '@mikata/reactivity';
import {
  persistedSignal,
  localStorageAdapter,
  sessionStorageAdapter,
  type StorageAdapter,
} from '../src';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('persistedSignal - basics', () => {
  it('seeds from initialValue when storage is empty', () => {
    const [theme] = persistedSignal('theme', 'light');
    expect(theme()).toBe('light');
  });

  it('rehydrates from localStorage on creation', () => {
    localStorage.setItem('theme', JSON.stringify('dark'));
    const [theme] = persistedSignal('theme', 'light');
    expect(theme()).toBe('dark');
  });

  it('writes to localStorage on set', () => {
    const [, setTheme] = persistedSignal('theme', 'light');
    setTheme('dark');
    expect(localStorage.getItem('theme')).toBe(JSON.stringify('dark'));
  });

  it('is reactive — effects re-run when the signal changes', () => {
    const [count, setCount] = persistedSignal('count', 0);
    const seen: number[] = [];
    effect(() => {
      seen.push(count());
    });
    setCount(1);
    flushSync();
    setCount(2);
    flushSync();
    expect(seen).toEqual([0, 1, 2]);
  });

  it('accepts an updater function like signal()', () => {
    const [count, setCount] = persistedSignal('count', 10);
    setCount((n) => n + 5);
    expect(count()).toBe(15);
    expect(JSON.parse(localStorage.getItem('count')!)).toBe(15);
  });

  it('clear() removes storage and resets to initialValue', () => {
    const handle = persistedSignal('theme', 'light');
    handle[1]('dark');
    handle.clear();
    expect(handle[0]()).toBe('light');
    expect(localStorage.getItem('theme')).toBeNull();
  });

  it('falls back to initialValue when the stored JSON is corrupt', () => {
    localStorage.setItem('theme', '{not-json}');
    const [theme] = persistedSignal('theme', 'light');
    expect(theme()).toBe('light');
  });
});

describe('persistedSignal - storage selection', () => {
  it('uses sessionStorage when storage: "session"', () => {
    const [, set] = persistedSignal('draft', '', { storage: 'session' });
    set('typing...');
    expect(sessionStorage.getItem('draft')).toBe(JSON.stringify('typing...'));
    expect(localStorage.getItem('draft')).toBeNull();
  });

  it('accepts a custom StorageAdapter', () => {
    const mem = new Map<string, string>();
    const adapter: StorageAdapter = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
      removeItem: (k) => void mem.delete(k),
    };
    const [, set] = persistedSignal('k', 0, { storage: adapter, sync: false });
    set(42);
    expect(mem.get('k')).toBe('42');
  });
});

describe('persistedSignal - versioned migration', () => {
  it('wraps values with {v,d} when version is set', () => {
    const [, set] = persistedSignal('prefs', { size: 'md' }, { version: 2, sync: false });
    set({ size: 'lg' });
    const raw = JSON.parse(localStorage.getItem('prefs')!);
    expect(raw).toEqual({ v: 2, d: { size: 'lg' } });
  });

  it('migrates when the stored version differs', () => {
    // Old v1 shape: { fontSize: 'md' }
    localStorage.setItem('prefs', JSON.stringify({ v: 1, d: { fontSize: 'md' } }));
    const [prefs] = persistedSignal('prefs', { size: 'xs' }, {
      version: 2,
      migrate: (old: any) => ({ size: old.fontSize }),
    });
    expect(prefs()).toEqual({ size: 'md' });
  });

  it('migrates unversioned legacy values', () => {
    localStorage.setItem('prefs', JSON.stringify('md'));
    const migrate = vi.fn((old) => ({ size: old }));
    const [prefs] = persistedSignal('prefs', { size: 'xs' }, {
      version: 1,
      migrate,
    });
    expect(migrate).toHaveBeenCalledWith('md', undefined);
    expect(prefs()).toEqual({ size: 'md' });
  });
});

describe('persistedSignal - cross-tab sync', () => {
  function openThemeChannel() {
    const bc = new BroadcastChannel('mikata:persist:theme');
    onTestFinished(() => bc.close());
    return bc;
  }

  // Check delivery to a live peer before asserting that disposed peers stayed unchanged.
  async function broadcastAndVerifyTheme() {
    const peer = persistedSignal('theme', 'light');
    onTestFinished(peer.dispose);
    const bc = openThemeChannel();
    bc.postMessage({ type: 'set', raw: JSON.stringify('dark') });
    await vi.waitFor(() => expect(peer[0]()).toBe('dark'));
  }

  it('receives updates from a BroadcastChannel message', broadcastAndVerifyTheme);

  it('does not echo its own writes back through the channel', async () => {
    const handle = persistedSignal('theme', 'light');
    onTestFinished(handle.dispose);
    const echoes: unknown[] = [];
    const bc = openThemeChannel();
    bc.onmessage = (e) => echoes.push(e.data);
    handle[1]('dark');
    // Exactly one broadcast, and it reflects the new value — not a re-echo.
    await vi.waitFor(() => expect(echoes).toHaveLength(1));
    expect(echoes[0]).toMatchObject({ type: 'set', raw: JSON.stringify('dark') });
  });

  it('clear() broadcasts a null-raw message to reset peers', async () => {
    const handle = persistedSignal('theme', 'light');
    onTestFinished(handle.dispose);
    const received: unknown[] = [];
    const bc = openThemeChannel();
    bc.onmessage = (e) => received.push(e.data);
    handle[1]('dark');
    handle.clear();
    await vi.waitFor(() => expect(received.at(-1)).toMatchObject({ type: 'set', raw: null }));
  });

  it('dispose() stops receiving cross-tab messages', async () => {
    const handle = persistedSignal('theme', 'light');
    handle.dispose();
    await broadcastAndVerifyTheme();
    expect(handle[0]()).toBe('light');
  });

  it('disposes with the scope it was created in', async () => {
    let handle!: ReturnType<typeof persistedSignal<string>>;
    const scope = createScope(() => {
      handle = persistedSignal('theme', 'light');
    });
    scope.dispose();
    await broadcastAndVerifyTheme();
    expect(handle[0]()).toBe('light');
  });

  it('does not subscribe the calling effect when set() runs inside it', () => {
    const handle = persistedSignal('theme', 'light');
    const [source, setSource] = signal('dark');
    let runs = 0;
    const stop = effect(() => {
      runs++;
      handle[1](source());
    });
    // A write from elsewhere must not re-run the effect.
    handle[1]('blue');
    flushSync();
    expect(runs).toBe(1);
    setSource('green');
    flushSync();
    expect(runs).toBe(2);
    stop();
    handle.dispose();
  });

  it('session storage defaults sync off', () => {
    const post = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
    onTestFinished(() => post.mockRestore());
    const handle = persistedSignal('draft', '', { storage: 'session' });
    onTestFinished(handle.dispose);
    handle[1]('typing');
    expect(post).not.toHaveBeenCalled();
  });
});

describe('persistedSignal - ready promise', () => {
  it('resolves immediately for sync adapters', async () => {
    const handle = persistedSignal('k', 0);
    await expect(handle.ready).resolves.toBeUndefined();
  });

  it('waits for async adapter hydration', async () => {
    let resolveGet!: (v: string | null) => void;
    const adapter: StorageAdapter = {
      async: true,
      getItem: () =>
        new Promise<string | null>((r) => {
          resolveGet = r;
        }),
      setItem: () => Promise.resolve(),
      removeItem: () => Promise.resolve(),
    };
    const handle = persistedSignal('k', 0, { storage: adapter, sync: false });
    expect(handle[0]()).toBe(0);
    resolveGet(JSON.stringify(99));
    await handle.ready;
    expect(handle[0]()).toBe(99);
  });

  it('does not let late async hydration overwrite a local write', async () => {
    let resolveGet!: (v: string | null) => void;
    const writes: string[] = [];
    const adapter: StorageAdapter = {
      async: true,
      getItem: () =>
        new Promise<string | null>((r) => {
          resolveGet = r;
        }),
      setItem: (_k, v) => {
        writes.push(v);
        return Promise.resolve();
      },
      removeItem: () => Promise.resolve(),
    };
    const handle = persistedSignal('k', 0, { storage: adapter, sync: false });
    handle[1](42);
    resolveGet(JSON.stringify(99));
    await handle.ready;
    expect(handle[0]()).toBe(42);
    expect(writes.at(-1)).toBe('42');
  });

  it('uses custom deserializers for versioned values', () => {
    const raw = 'v2|dark';
    const adapter: StorageAdapter = {
      getItem: () => raw,
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    const [theme] = persistedSignal('theme', 'light', {
      storage: adapter,
      sync: false,
      version: 2,
      serialize: (value) => {
        const wrapped = value as unknown as { v: number; d: string };
        return `v${wrapped.v}|${wrapped.d}`;
      },
      deserialize: (value) => {
        const [, v, d] = /^v(\d+)\|(.*)$/.exec(value)!;
        return { v: Number(v), d } as unknown as string;
      },
    });
    expect(theme()).toBe('dark');
  });
});

describe('persistedSignal - adapter smoke', () => {
  it('localStorage adapter round-trips', () => {
    localStorageAdapter.setItem('x', 'y');
    expect(localStorageAdapter.getItem('x')).toBe('y');
    localStorageAdapter.removeItem('x');
    expect(localStorageAdapter.getItem('x')).toBeNull();
  });

  it('sessionStorage adapter round-trips', () => {
    sessionStorageAdapter.setItem('x', 'y');
    expect(sessionStorageAdapter.getItem('x')).toBe('y');
    sessionStorageAdapter.removeItem('x');
    expect(sessionStorageAdapter.getItem('x')).toBeNull();
  });
});

describe('failed initial read', () => {
  it('resolves ready and keeps the initial value', async () => {
    const saved = persistedSignal('broken', 5, {
      sync: false,
      storage: {
        getItem: () => Promise.reject(new Error('database is blocked')),
        setItem: () => {},
        removeItem: () => {},
      },
    });
    await expect(saved.ready).resolves.toBeUndefined();
    expect(saved[0]()).toBe(5);
  });

  it('exposes controls as 3rd tuple element, invokes onError, and supports debounced writes', async () => {
    vi.useFakeTimers();
    const errors: Array<{ op: string }> = [];
    const writes: string[] = [];
    const [val, setVal, ctrl] = persistedSignal('debounced', 'a', {
      sync: false,
      debounce: 50,
      onError: (_err, op) => errors.push({ op }),
      storage: {
        getItem: () => null,
        setItem: (_k, v) => {
          writes.push(v);
          if (v === '"fail"') throw new Error('quota');
        },
        removeItem: () => {},
      },
    });

    setVal('b');
    setVal('c');
    expect(val()).toBe('c');
    expect(writes).toEqual([]);

    vi.advanceTimersByTime(50);
    expect(writes).toEqual(['"c"']);

    setVal('fail');
    vi.advanceTimersByTime(50);
    expect(errors).toEqual([{ op: 'write' }]);

    ctrl.clear();
    expect(val()).toBe('a');
    ctrl.dispose();
    vi.useRealTimers();
  });
});
