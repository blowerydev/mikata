import { getCurrentScope } from '@mikata/reactivity';
import { stableStringify } from './ssr-registry';

const QUERY_CLIENT_CONTEXT_KEY: symbol = Symbol.for('mikata:query-client');

export interface QueryClientOptions {
  /** Maximum cached keys held by this client (LRU eviction). Default: 100. */
  maxCacheEntries?: number;
}

export interface PrefetchQueryOptions<T, K = unknown> {
  key: K;
  fn: (key: K, info: { signal: AbortSignal }) => Promise<T>;
  staleTime?: number;
}

interface CacheEntry {
  data: unknown;
  at: number;
}

type KeyListener = (data: unknown) => void;

export interface QueryClient {
  /** Read the cached value for `key`, or `undefined` if not cached. */
  getQueryData<T = unknown>(key: unknown): T | undefined;
  /**
   * Write (or update) cached data for `key` and notify any active queries
   * watching that key. Useful for optimistic updates after mutations.
   */
  setQueryData<T>(key: unknown, updater: T | ((prev: T | undefined) => T)): T;
  /** Warm the cache for `key` if no fresh entry exists. */
  prefetchQuery<T, K = unknown>(options: PrefetchQueryOptions<T, K>): Promise<T>;
  /**
   * Drop cached entries (and trigger refetches on matching active queries).
   * Pass a key, predicate `(keyId) => boolean`, or omit to invalidate all.
   */
  invalidateQueries(filter?: unknown | ((keyId: string) => boolean)): Promise<void>;
  /** Clear all cached entries and in-flight tracking. */
  clear(): void;

  /** @internal */
  _getFresh(keyId: string, staleTime: number): CacheEntry | undefined;
  /** @internal */
  _remember(keyId: string, data: unknown): void;
  /** @internal */
  _getInFlight(keyId: string): Promise<unknown> | undefined;
  /** @internal */
  _setInFlight(keyId: string, promise: Promise<unknown> | null): void;
  /** @internal */
  _subscribe(keyId: string, listener: KeyListener, refetch: () => Promise<unknown>): () => void;
  /** @internal */
  _capacity: number;
}

export function createQueryClient(options: QueryClientOptions = {}): QueryClient {
  const capacity = options.maxCacheEntries ?? 100;
  if (!Number.isSafeInteger(capacity) || capacity < 0) {
    throw new RangeError('maxCacheEntries must be a non-negative safe integer');
  }

  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<unknown>>();
  const listeners = new Map<string, Set<{ onData: KeyListener; refetch: () => Promise<unknown> }>>();

  function remember(keyId: string, data: unknown): void {
    if (capacity === 0) return;
    cache.delete(keyId);
    cache.set(keyId, { data, at: Date.now() });
    if (cache.size > capacity) {
      cache.delete(cache.keys().next().value!);
    }
  }

  function getFresh(keyId: string, staleTime: number): CacheEntry | undefined {
    if (capacity === 0 || staleTime <= 0) return undefined;
    const entry = cache.get(keyId);
    if (!entry) return undefined;
    if (Date.now() - entry.at >= staleTime) return undefined;
    // Refresh LRU order without extending freshness timestamp.
    cache.delete(keyId);
    cache.set(keyId, entry);
    return entry;
  }

  const client: QueryClient = {
    _capacity: capacity,
    _getFresh: getFresh,
    _remember: remember,
    _getInFlight: (keyId) => inFlight.get(keyId),
    _setInFlight: (keyId, promise) => {
      if (promise) inFlight.set(keyId, promise);
      else inFlight.delete(keyId);
    },
    _subscribe(keyId, onData, refetch) {
      let set = listeners.get(keyId);
      if (!set) {
        set = new Set();
        listeners.set(keyId, set);
      }
      const entry = { onData, refetch };
      set.add(entry);
      return () => {
        set!.delete(entry);
        if (set!.size === 0) listeners.delete(keyId);
      };
    },

    getQueryData<T = unknown>(key: unknown): T | undefined {
      return cache.get(stableStringify(key))?.data as T | undefined;
    },

    setQueryData<T>(key: unknown, updater: T | ((prev: T | undefined) => T)): T {
      const keyId = stableStringify(key);
      const prev = cache.get(keyId)?.data as T | undefined;
      const next =
        typeof updater === 'function'
          ? (updater as (p: T | undefined) => T)(prev)
          : updater;
      remember(keyId, next);
      const subs = listeners.get(keyId);
      if (subs) {
        for (const sub of subs) sub.onData(next);
      }
      return next;
    },

    async prefetchQuery<T, K = unknown>(opts: PrefetchQueryOptions<T, K>): Promise<T> {
      const keyId = stableStringify(opts.key);
      const staleTime = opts.staleTime ?? 0;
      const fresh = getFresh(keyId, staleTime);
      if (fresh) return fresh.data as T;

      const existing = inFlight.get(keyId);
      if (existing) return existing as Promise<T>;

      const controller = new AbortController();
      const promise = opts.fn(opts.key, { signal: controller.signal }).then((result) => {
        remember(keyId, result);
        return result;
      }).finally(() => {
        if (inFlight.get(keyId) === promise) inFlight.delete(keyId);
      });
      inFlight.set(keyId, promise);
      return promise;
    },

    async invalidateQueries(filter?: unknown | ((keyId: string) => boolean)): Promise<void> {
      const refetches: Promise<unknown>[] = [];

      if (filter !== undefined && typeof filter !== 'function') {
        // Exact-key fast path: compute keyId once and do O(1) Map operations.
        const targetId = stableStringify(filter);
        cache.delete(targetId);
        const subs = listeners.get(targetId);
        if (subs) {
          for (const sub of subs) {
            refetches.push(sub.refetch().catch(() => undefined));
          }
        }
      } else if (filter === undefined) {
        cache.clear();
        for (const subs of listeners.values()) {
          for (const sub of subs) {
            refetches.push(sub.refetch().catch(() => undefined));
          }
        }
      } else {
        const predicate = filter as (keyId: string) => boolean;
        for (const keyId of [...cache.keys()]) {
          if (predicate(keyId)) cache.delete(keyId);
        }
        for (const [keyId, subs] of listeners) {
          if (!predicate(keyId)) continue;
          for (const sub of subs) {
            refetches.push(sub.refetch().catch(() => undefined));
          }
        }
      }

      if (refetches.length > 0) await Promise.all(refetches);
    },

    clear(): void {
      cache.clear();
      inFlight.clear();
    },
  };

  return client;
}

/** Find a QueryClient provided on an ancestor scope, or null if none. */
export function findProvidedQueryClient(): QueryClient | null {
  let scope = getCurrentScope();
  while (scope) {
    const client = scope.getContext(QUERY_CLIENT_CONTEXT_KEY);
    if (client) return client as QueryClient;
    scope = scope.parent;
  }
  return null;
}

/**
 * Provide a `QueryClient` to all descendant `createQuery()` and
 * `useQueryClient()` calls in the current reactive scope.
 */
export function provideQueryClient(client: QueryClient): void {
  const scope = getCurrentScope();
  if (!scope) {
    throw new Error('[mikata/store] provideQueryClient() must be called inside a reactive scope.');
  }
  scope.setContext(QUERY_CLIENT_CONTEXT_KEY, client);
}

/**
 * Retrieve the nearest `QueryClient` provided by `provideQueryClient()`.
 * Throws if no `QueryClient` was provided in an ancestor scope.
 */
export function useQueryClient(): QueryClient {
  const client = findProvidedQueryClient();
  if (!client) {
    throw new Error(
      '[mikata/store] useQueryClient() called outside a provideQueryClient() scope. ' +
      'Call provideQueryClient(createQueryClient()) in a parent component.'
    );
  }
  return client;
}
