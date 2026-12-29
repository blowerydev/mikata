import { describe, it, expect, vi, beforeEach } from 'vitest';
import { effect, flushSync, computed, signal, createScope } from '@mikata/reactivity';
import {
  createStore,
  createQuery,
  createMutation,
  createQueryClient,
  provideQueryClient,
  useQueryClient,
  createSelector,
  invalidateTags,
  readHydratedData,
  setHydrationGlobal,
  stableStringify,
} from '../src/index';
import { _resetTagRegistry } from '../src/query';

describe('createStore', () => {
  it('creates a reactive store', () => {
    const [store] = createStore({ count: 0 });
    expect(store.count).toBe(0);
  });

  it('setState with partial update', () => {
    const [store, setStore] = createStore({ count: 0, name: 'Alice' });
    setStore({ count: 5 });
    expect(store.count).toBe(5);
    expect(store.name).toBe('Alice');
  });

  it('setState with callback', () => {
    const [store, setStore] = createStore({ count: 0 });
    setStore((s) => {
      s.count = 10;
    });
    expect(store.count).toBe(10);
  });

  it('triggers effects on state change', () => {
    const [store, setStore] = createStore({ count: 0 });
    const values: number[] = [];

    effect(() => {
      values.push(store.count);
    });
    expect(values).toEqual([0]);

    setStore({ count: 1 });
    flushSync();
    expect(values).toEqual([0, 1]);
  });

  it('warns on direct mutation in dev mode', () => {
    const [store] = createStore({ count: 0 });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // Direct mutation should throw (proxy returns false in strict mode)
    expect(() => {
      (store as any).count = 5;
    }).toThrow();

    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Direct mutation')
    );

    errorSpy.mockRestore();
  });

  it('does not modify the original object', () => {
    const original = { count: 0 };
    const [store, setStore] = createStore(original);
    setStore({ count: 5 });
    expect(original.count).toBe(0);
    expect(store.count).toBe(5);
  });

  it('guards nested object mutations in dev mode and allows non-cloneable values', () => {
    const callback = () => 'ok';
    const [store, setStore] = createStore({ nested: { x: 1 }, cb: callback });
    expect(store.cb()).toBe('ok');

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => {
      (store.nested as any).x = 2;
    }).toThrow();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Direct mutation'));
    errorSpy.mockRestore();

    setStore((s) => { s.nested.x = 42; });
    expect(store.nested.x).toBe(42);
  });
});

describe('createQuery', () => {
  it('fetches data and updates status', async () => {
    const mockFn = vi.fn().mockResolvedValue({ name: 'Alice' });

    const query = createQuery({
      key: () => 'user-1',
      fn: mockFn,
      retry: false,
    });

    expect(query.status()).toBe('loading');
    expect(query.data()).toBeUndefined();

    // Wait for the fetch to complete
    await vi.waitFor(() => {
      expect(query.status()).toBe('success');
    });

    expect(query.data()).toEqual({ name: 'Alice' });
    expect(query.error()).toBeNull();
  });

  it('handles errors', async () => {
    const mockFn = vi.fn().mockRejectedValue(new Error('Network error'));

    const query = createQuery({
      key: () => 'user-1',
      fn: mockFn,
      retry: false,
    });

    await vi.waitFor(() => {
      expect(query.status()).toBe('error');
    });

    expect(query.error()?.message).toBe('Network error');
    expect(query.data()).toBeUndefined();
  });

  it('runs fn exactly once per key change — does not refetch from its own setData', async () => {
    // Regression: execute() reads data() before its first await, so without
    // wrapping the call in untrack(), the key-watching effect would subscribe
    // to data and re-run every time setData fired — doubling every fetch and
    // making invalidation counts unpredictable.
    const fn = vi.fn().mockResolvedValue('hello');
    const query = createQuery({
      key: () => 'k',
      fn,
      retry: false,
    });
    await vi.waitFor(() => expect(query.status()).toBe('success'));
    // Give the scheduler one more tick to surface any stray re-runs.
    await new Promise((r) => setTimeout(r, 20));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not fetch when enabled is false', async () => {
    const mockFn = vi.fn().mockResolvedValue('data');

    createQuery({
      key: () => 'key',
      fn: mockFn,
      enabled: () => false,
    });

    // Wait a bit to ensure no fetch
    await new Promise((r) => setTimeout(r, 50));
    expect(mockFn).not.toHaveBeenCalled();
  });
});

describe('createQuery staleTime and retries', () => {
  it.each(['switch', 'dispose'])('drops a failure during retry backoff on %s', async (operation) => {
    vi.useFakeTimers();
    const [key, setKey] = signal('old');
    const fn = vi.fn(async (value: string) => {
      if (value === 'old') throw new Error('old failure');
      return value;
    });
    let query!: ReturnType<typeof createQuery>;
    const scope = createScope(() => {
      query = createQuery({ key, fn, retry: 1, retryDelay: 100 });
    });
    try {
      await vi.advanceTimersByTimeAsync(10);
      expect(fn).toHaveBeenCalledTimes(1);
      if (operation === 'switch') {
        setKey('new');
        flushSync();
      } else {
        scope.dispose();
      }
      await vi.advanceTimersByTimeAsync(120);
      expect(query.error()).toBeNull();
      expect(fn).toHaveBeenCalledTimes(operation === 'switch' ? 2 : 1);
      if (operation === 'switch') {
        expect(query.status()).toBe('success');
        expect(query.data()).toBe('new');
        expect(query.isFetching()).toBe(false);
      }
    } finally {
      scope.dispose();
      vi.useRealTimers();
    }
  });

  it.each([[undefined, 100], [8, 8], [0, 0]] as const)(
    'retains at most %s recent search keys regardless of freshness',
    async (maxCacheEntries, retained) => {
      const [key, setKey] = signal(0);
      const fn = vi.fn(async (value: number) => value);
      const scope = createScope(() => {
        createQuery({ key, fn, staleTime: Infinity, maxCacheEntries });
      });
      const visit = async (value: number) => {
        setKey(value);
        flushSync();
        await Promise.resolve();
      };
      try {
        for (let i = 0; i < 1000; i++) await visit(i);
        expect(fn).toHaveBeenCalledTimes(1000);
        // Probe in reverse order. Skip 999 because it is already active.
        for (let i = 998; i >= 0; i--) await visit(i);
        expect(fn).toHaveBeenCalledTimes(1000 + 1000 - Math.max(1, retained));
      } finally {
        scope.dispose();
      }
    },
  );

  it('refreshes recency on hits and evicts the least recently used key', async () => {
    const [key, setKey] = signal('a');
    const fn = vi.fn(async (value: string) => value);
    const scope = createScope(() => {
      createQuery({ key, fn, staleTime: Infinity, maxCacheEntries: 2 });
    });
    try {
      for (const value of ['a', 'b', 'a', 'c', 'a', 'b']) {
        setKey(value);
        flushSync();
        await Promise.resolve();
      }
      expect(fn.mock.calls.map(([value]) => value)).toEqual(['a', 'b', 'c', 'b']);
    } finally {
      scope.dispose();
    }
  });

  it.each([-1, 1.5, Infinity, NaN])('rejects invalid capacity %s', maxCacheEntries => {
    expect(() => createQuery({ key: () => 1, fn: async () => 1, maxCacheEntries })).toThrow('maxCacheEntries');
  });

  it('reuses fresh data when a key becomes active again within staleTime', async () => {
    const [id, setId] = signal('a');
    const fn = vi.fn(async (key: string) => `data:${key}`);
    const query = createQuery({ key: id, fn, retry: false, staleTime: 60_000 });
    await vi.waitFor(() => expect(query.data()).toBe('data:a'));
    setId('b');
    await vi.waitFor(() => expect(query.data()).toBe('data:b'));
    setId('a');
    await vi.waitFor(() => expect(query.data()).toBe('data:a'));
    expect(fn).toHaveBeenCalledTimes(2);
    expect(query.isFetching()).toBe(false);
  });

  it('refetches a key that returns after staleTime has passed', async () => {
    const [id, setId] = signal('a');
    const fn = vi.fn(async (key: string) => `data:${key}`);
    const query = createQuery({ key: id, fn, retry: false });
    await vi.waitFor(() => expect(query.data()).toBe('data:a'));
    setId('b');
    await vi.waitFor(() => expect(query.data()).toBe('data:b'));
    setId('a');
    await vi.waitFor(() => expect(fn).toHaveBeenCalledTimes(3));
  });

  it('gives a manual refetch the full retry budget after an exhausted failure', async () => {
    let calls = 0;
    const query = createQuery({
      key: () => 'flaky',
      fn: async () => {
        calls++;
        throw new Error('down');
      },
      retry: 1,
      retryDelay: 0,
    });
    await vi.waitFor(() => expect(query.status()).toBe('error'));
    expect(calls).toBe(2);
    await query.refetch();
    expect(calls).toBe(4);
  });
});

describe('readHydratedData', () => {
  it('serves a key during hydration and drops it afterwards', async () => {
    const key = stableStringify('user:9');
    (globalThis as Record<string, unknown>).__MIKATA_STATE__ = { [key]: { name: 'Ada' } };
    try {
      expect(readHydratedData('user:9')).toEqual({ name: 'Ada' });
      // Same synchronous pass: a second instance still sees it.
      expect(readHydratedData('user:9')).toEqual({ name: 'Ada' });
      await new Promise((r) => setTimeout(r, 0));
      expect(readHydratedData('user:9')).toBeUndefined();
    } finally {
      delete (globalThis as Record<string, unknown>).__MIKATA_STATE__;
    }
  });

  it('reads a custom global set with setHydrationGlobal', () => {
    const key = stableStringify('k');
    (globalThis as Record<string, unknown>).__APP_STATE__ = { [key]: 1 };
    setHydrationGlobal('__APP_STATE__');
    try {
      expect(readHydratedData('k')).toBe(1);
    } finally {
      setHydrationGlobal('__MIKATA_STATE__');
      delete (globalThis as Record<string, unknown>).__APP_STATE__;
    }
  });
});

describe('createMutation', () => {
  it('mutates and updates status', async () => {
    const onSuccess = vi.fn();
    const mutation = createMutation({
      fn: async (name: string) => ({ id: 1, name }),
      onSuccess,
    });

    expect(mutation.status()).toBe('idle');

    const result = await mutation.mutate('Alice');

    expect(result).toEqual({ id: 1, name: 'Alice' });
    expect(mutation.status()).toBe('success');
    expect(mutation.data()).toEqual({ id: 1, name: 'Alice' });
    expect(onSuccess).toHaveBeenCalledWith({ id: 1, name: 'Alice' }, 'Alice');
  });

  it('handles mutation errors', async () => {
    const onError = vi.fn();
    const mutation = createMutation({
      fn: async () => {
        throw new Error('Failed');
      },
      onError,
    });

    await mutation.mutate(undefined);

    expect(mutation.status()).toBe('error');
    expect(mutation.error()?.message).toBe('Failed');
    expect(onError).toHaveBeenCalled();
  });

  it('resets state', async () => {
    const mutation = createMutation({
      fn: async (x: number) => x * 2,
    });

    await mutation.mutate(5);
    expect(mutation.status()).toBe('success');

    mutation.reset();
    expect(mutation.status()).toBe('idle');
    expect(mutation.data()).toBeUndefined();
  });
});

describe('invalidateTags', () => {
  beforeEach(() => {
    _resetTagRegistry();
  });

  it('a mutation invalidates a tagged query, triggering a refetch', async () => {
    const fetchUsers = vi.fn().mockResolvedValue(['alice']);
    const query = createQuery({
      key: () => 'users',
      fn: fetchUsers,
      tags: ['user'],
      retry: false,
    });
    await vi.waitFor(() => expect(query.status()).toBe('success'));
    expect(fetchUsers).toHaveBeenCalledTimes(1);

    const addUser = createMutation({
      fn: async (name: string) => ({ id: 1, name }),
      invalidates: ['user'],
    });
    await addUser.mutate('bob');

    await vi.waitFor(() => expect(fetchUsers).toHaveBeenCalledTimes(2));
  });

  it('deduplicates refetches when multiple overlapping tags match the same query', async () => {
    const fetchUser = vi.fn().mockResolvedValue({ id: 42 });
    const query = createQuery({
      key: () => 42,
      fn: fetchUser,
      tags: ['user', 'user:42'],
      retry: false,
    });
    await vi.waitFor(() => expect(query.status()).toBe('success'));
    expect(fetchUser).toHaveBeenCalledTimes(1);

    await invalidateTags(['user', 'user:42']);

    // Tagged twice, invalidated twice — but should only refetch ONCE.
    expect(fetchUser).toHaveBeenCalledTimes(2);
  });

  it('mutation invalidates derive tags from the result', async () => {
    const fetchUser = vi.fn().mockResolvedValue({ id: 7, name: 'Cara' });
    createQuery({
      key: () => 7,
      fn: fetchUser,
      tags: ['user:7'],
      retry: false,
    });
    await vi.waitFor(() => expect(fetchUser).toHaveBeenCalledTimes(1));

    const edit = createMutation({
      fn: async (patch: { id: number; name: string }) => patch,
      invalidates: (result) => [`user:${result.id}`],
    });
    await edit.mutate({ id: 7, name: 'Carol' });

    await vi.waitFor(() => expect(fetchUser).toHaveBeenCalledTimes(2));
  });

  it('standalone invalidateTags() refetches matching queries', async () => {
    const fetchAuth = vi.fn().mockResolvedValue({ role: 'admin' });
    createQuery({
      key: () => 'me',
      fn: fetchAuth,
      tags: ['auth'],
      retry: false,
    });
    await vi.waitFor(() => expect(fetchAuth).toHaveBeenCalledTimes(1));

    await invalidateTags('auth');
    expect(fetchAuth).toHaveBeenCalledTimes(2);
  });

  it('unrelated tags do not trigger refetches', async () => {
    const fetchUsers = vi.fn().mockResolvedValue([]);
    const fetchOrders = vi.fn().mockResolvedValue([]);
    createQuery({ key: () => 'u', fn: fetchUsers, tags: ['user'], retry: false });
    createQuery({ key: () => 'o', fn: fetchOrders, tags: ['order'], retry: false });
    await vi.waitFor(() => {
      expect(fetchUsers).toHaveBeenCalledTimes(1);
      expect(fetchOrders).toHaveBeenCalledTimes(1);
    });

    await invalidateTags('order');
    expect(fetchUsers).toHaveBeenCalledTimes(1);
    expect(fetchOrders).toHaveBeenCalledTimes(2);
  });

  it('queries unregister when their owning scope disposes', async () => {
    const fetchUsers = vi.fn().mockResolvedValue([]);
    const scope = createScope(() => {
      createQuery({
        key: () => 'u',
        fn: fetchUsers,
        tags: ['user'],
        retry: false,
      });
    });
    await vi.waitFor(() => expect(fetchUsers).toHaveBeenCalledTimes(1));

    scope.dispose();
    await invalidateTags('user');
    // Scope was disposed — the query should not have been refetched.
    expect(fetchUsers).toHaveBeenCalledTimes(1);
  });

  it('invalidating an unknown tag is a no-op and resolves', async () => {
    await expect(invalidateTags('nobody-tagged-this')).resolves.toBeUndefined();
  });
});

describe('QueryClient sharing, deduplication, keepPreviousData & mutateAsync', () => {
  it('useQueryClient() returns the provided client and throws outside a provider', () => {
    expect(() => useQueryClient()).toThrow(/provideQueryClient/);
    const client = createQueryClient();
    const scope = createScope(() => {
      provideQueryClient(client);
      expect(useQueryClient()).toBe(client);
    });
    scope.dispose();
  });

  it('deduplicates concurrent in-flight fetches and shares fresh cache across queries', async () => {
    const client = createQueryClient();
    const fn = vi.fn(async (id: string) => {
      await new Promise((r) => setTimeout(r, 15));
      return { id, name: `User ${id}` };
    });

    let q1!: ReturnType<typeof createQuery<{ id: string; name: string }, string>>;
    let q2!: ReturnType<typeof createQuery<{ id: string; name: string }, string>>;
    const scope = createScope(() => {
      provideQueryClient(client);
      q1 = createQuery({ key: () => '42', fn, staleTime: 60_000, retry: false });
      q2 = createQuery({ key: () => '42', fn, staleTime: 60_000, retry: false });
    });

    await vi.waitFor(() => {
      expect(q1.status()).toBe('success');
      expect(q2.status()).toBe('success');
    });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(q1.data()).toEqual({ id: '42', name: 'User 42' });
    expect(q2.data()).toEqual({ id: '42', name: 'User 42' });

    // Optimistic update via setQueryData updates all subscribed queries immediately
    client.setQueryData('42', { id: '42', name: 'Updated' });
    expect(q1.data()).toEqual({ id: '42', name: 'Updated' });
    expect(q2.data()).toEqual({ id: '42', name: 'Updated' });

    scope.dispose();
  });

  it('clears previous data on key switch unless keepPreviousData is true', async () => {
    const [id, setId] = signal('a');
    const releases: Array<() => void> = [];
    const fn = vi.fn(async (k: string) => {
      if (k === 'b') {
        await new Promise<void>((r) => { releases.push(r); });
      }
      return `val:${k}`;
    });

    const qDefault = createQuery({ key: id, fn, retry: false });
    const qKeep = createQuery({ key: id, fn, retry: false, keepPreviousData: true });
    await vi.waitFor(() => {
      expect(qDefault.data()).toBe('val:a');
      expect(qKeep.data()).toBe('val:a');
    });

    setId('b');
    flushSync();
    expect(qDefault.data()).toBeUndefined();
    expect(qKeep.data()).toBe('val:a');
    for (const r of releases) r();
    await vi.waitFor(() => {
      expect(qDefault.data()).toBe('val:b');
      expect(qKeep.data()).toBe('val:b');
    });
  });

  it('createMutation exposes isError, isSuccess, and throwing mutateAsync', async () => {
    const m = createMutation({
      fn: async (fail: boolean) => {
        if (fail) throw new Error('boom');
        return 'ok';
      },
    });
    expect(m.isSuccess()).toBe(false);
    expect(m.isError()).toBe(false);

    expect(await m.mutateAsync(false)).toBe('ok');
    expect(m.isSuccess()).toBe(true);
    expect(m.isError()).toBe(false);

    await expect(m.mutateAsync(true)).rejects.toThrow('boom');
    expect(m.isError()).toBe(true);
    expect(m.isSuccess()).toBe(false);
  });
});

describe('createSelector', () => {
  it('only notifies the items whose selection state changed', () => {
    const [selected, setSelected] = signal(1);
    const isSelected = createSelector(() => selected());

    const runs: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
    const scope = createScope(() => {
      for (const id of [1, 2, 3]) {
        effect(() => {
          isSelected(id);
          runs[id]++;
        });
      }
    });

    expect(runs).toEqual({ 1: 1, 2: 1, 3: 1 });

    setSelected(2);
    flushSync();
    // Only items 1 (was selected) and 2 (now selected) should re-run
    expect(runs).toEqual({ 1: 2, 2: 2, 3: 1 });

    setSelected(3);
    flushSync();
    expect(runs).toEqual({ 1: 2, 2: 3, 3: 2 });

    scope.dispose();
  });

  it('prunes stale item signals when the reading scope disposes', () => {
    const [selected, setSelected] = signal(0);
    // The watcher calls a custom equals twice per live key on each source
    // change, so the call count shows how many keys it still holds.
    let equalsCalls = 0;
    const isSelected = createSelector<number, number>(
      () => selected(),
      (a, b) => {
        equalsCalls++;
        return a === b;
      }
    );

    // Register 500 items across 50 disposable scopes, then dispose them all.
    for (let round = 0; round < 50; round++) {
      const scope = createScope(() => {
        for (let id = round * 10; id < round * 10 + 10; id++) {
          effect(() => {
            isSelected(id);
          });
        }
      });
      scope.dispose();
    }

    // After disposing everything, no key has subscribers. Trigger a source
    // change and measure equals calls.
    equalsCalls = 0;
    setSelected(1);
    flushSync();
    // Buckets without subscribers are pruned before equals is called.
    expect(equalsCalls).toBeLessThan(5);
  });

  it('reuses the signal while refs > 0, recreates after all refs drop', () => {
    const [selected, setSelected] = signal(1);
    const isSelected = createSelector(() => selected());

    const calls1: boolean[] = [];
    const scope1 = createScope(() => {
      effect(() => {
        calls1.push(isSelected(1));
      });
    });

    expect(calls1).toEqual([true]);

    setSelected(2);
    flushSync();
    expect(calls1).toEqual([true, false]);

    scope1.dispose();

    // After scope1 disposes, item 1 has no subscribers. Toggling back must
    // not throw, and a new scope observing the same item must start fresh.
    setSelected(1);
    flushSync();

    const calls2: boolean[] = [];
    const scope2 = createScope(() => {
      effect(() => {
        calls2.push(isSelected(1));
      });
    });

    // Fresh entry should start from the current source value (1 → true)
    expect(calls2).toEqual([true]);

    setSelected(3);
    flushSync();
    expect(calls2).toEqual([true, false]);

    scope2.dispose();
  });
});

describe('stableStringify with built-in objects', () => {
  it('tells dates, maps and sets apart by their contents', () => {
    const day = (n: number) => new Date(Date.UTC(2020, 0, n));
    expect(stableStringify([day(1)])).not.toBe(stableStringify([day(2)]));
    expect(stableStringify(new Set([1]))).not.toBe(stableStringify(new Set([2])));
    expect(stableStringify(new Map([['a', 1]]))).not.toBe(stableStringify(new Map([['a', 2]])));
  });

  it('ignores the insertion order of maps and sets', () => {
    expect(stableStringify(new Set([1, 2]))).toBe(stableStringify(new Set([2, 1])));
    expect(stableStringify(new Map([['a', 1], ['b', 2]]))).toBe(
      stableStringify(new Map([['b', 2], ['a', 1]])),
    );
  });

  it('does not confuse a set with an array', () => {
    expect(stableStringify(new Set([1]))).not.toBe(stableStringify([1]));
  });
});
