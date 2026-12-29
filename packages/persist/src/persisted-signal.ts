import {
  signal,
  untrack,
  getCurrentScope,
  type ReadSignal,
  type WriteSignal,
} from '@mikata/reactivity';
import {
  localStorageAdapter,
  sessionStorageAdapter,
  type StorageAdapter,
} from './storage';

export interface PersistOptions<T> {
  /**
   * Where to persist. Strings select the built-in adapters; pass a custom
   * `StorageAdapter` for IndexedDB or app-specific stores.
   * Default: `'local'`.
   */
  storage?: 'local' | 'session' | StorageAdapter;
  /**
   * Mirror writes to other tabs. Default: `true` for `'local'`, `false` for
   * `'session'` (session storage is tab-scoped, sync would be surprising).
   */
  sync?: boolean;
  /** Custom serializer. Default: `JSON.stringify`. */
  serialize?: (value: T) => string;
  /** Custom deserializer. Default: `JSON.parse`. */
  deserialize?: (raw: string) => T;
  /**
   * Optional schema version. When set, serialized values are wrapped as
   * `{v,d}`. On read, if the stored version is missing or differs,
   * `migrate(oldData, oldVersion)` supplies the value; without `migrate`,
   * `initialValue` is used. Storage keeps the old entry until the next write.
   */
  version?: number;
  migrate?: (oldData: unknown, oldVersion: number | undefined) => T;
  /**
   * Optional debounce window in milliseconds before flushing writes to the
   * storage adapter and broadcasting to other tabs. In-memory signal updates
   * remain immediate. Default: `0` (synchronous write).
   */
  debounce?: number;
  /**
   * Called when storage read, decode, write, or clear fails (e.g. quota
   * exceeded, private browsing restrictions, corrupt JSON).
   */
  onError?: (error: unknown, op: 'read' | 'write' | 'clear') => void;
}

export interface PersistControls {
  /**
   * Resolves once the initial value has been loaded (meaningful for async adapters).
   * A failed read leaves `initialValue` in place.
   */
  ready: Promise<void>;
  /** Remove the stored value, reset to `initialValue`, and notify other tabs. */
  clear(): void;
  /** Stop listening for cross-tab updates and cancel any pending debounced write. */
  dispose(): void;
}

export type PersistedSignal<T> = [ReadSignal<T>, WriteSignal<T>, PersistControls] &
  PersistControls;

const CHANNEL_PREFIX = 'mikata:persist:';

function resolveAdapter(opt: PersistOptions<unknown>['storage']): StorageAdapter {
  if (!opt || opt === 'local') return localStorageAdapter;
  if (opt === 'session') return sessionStorageAdapter;
  return opt;
}

function resolveSync(opt: PersistOptions<unknown>): boolean {
  if (opt.sync !== undefined) return opt.sync;
  return opt.storage === undefined || opt.storage === 'local';
}

/**
 * Create a [read, write] tuple whose value is mirrored to a Storage
 * (localStorage/sessionStorage/IndexedDB) and synchronized across tabs via
 * BroadcastChannel.
 *
 * Shape matches `signal()` so consumers can `const [theme, setTheme] = ...`
 * and pass the getter anywhere a ReadSignal is expected.
 *
 * Cross-tab sync uses one BroadcastChannel per storage key, scoped with
 * `mikata:persist:` so it won't collide with user channels. We also listen
 * for the `storage` event as a fallback for browsers / environments where
 * BroadcastChannel is missing.
 */
export function persistedSignal<T>(
  key: string,
  initialValue: T,
  options: PersistOptions<T> = {},
): PersistedSignal<T> {
  const adapter = resolveAdapter(options.storage);
  const sync = resolveSync(options as PersistOptions<unknown>);
  const serialize = options.serialize ?? JSON.stringify;
  const deserialize = (options.deserialize ?? JSON.parse) as (raw: string) => T;
  const version = options.version;
  const migrate = options.migrate;
  const debounceMs = options.debounce ?? 0;
  const onError = options.onError;
  let localWriteGeneration = 0;
  let writeTimer: ReturnType<typeof setTimeout> | null = null;

  const [get, setRaw] = signal<T>(initialValue);

  function encode(value: T): string {
    return version !== undefined
      ? serialize({ v: version, d: value } as unknown as T)
      : serialize(value);
  }

  function decode(raw: string): T {
    if (version === undefined) return deserialize(raw);
    const parsed = deserialize(raw) as unknown as { v?: number; d?: unknown };
    if (parsed && typeof parsed === 'object' && 'v' in parsed && 'd' in parsed) {
      if (parsed.v === version) return parsed.d as T;
      return migrate ? migrate(parsed.d, parsed.v) : initialValue;
    }
    // Unversioned legacy value.
    return migrate ? migrate(parsed, undefined) : initialValue;
  }

  // `applyRemote` writes through `setRaw`, so remote values are never stored
  // or broadcast again. The flag covers `subscribe()` listeners that call the
  // public setter while one is applied: echoing that would ping-pong tabs.
  let applyingRemote = false;

  function applyRemote(value: T): void {
    applyingRemote = true;
    try {
      setRaw(() => value);
    } finally {
      applyingRemote = false;
    }
  }

  // --- Cross-tab plumbing -------------------------------------------------

  let channel: BroadcastChannel | null = null;
  let storageListener: ((e: StorageEvent) => void) | null = null;

  if (sync && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL_PREFIX + key);
    channel.onmessage = (e) => {
      const data = e.data as { type: 'set'; raw: string | null } | undefined;
      if (!data) return;
      if (data.type === 'set') {
        applyRemote(data.raw === null ? initialValue : safeDecode(data.raw));
      }
    };
  } else if (sync && adapter === localStorageAdapter && typeof window !== 'undefined') {
    // Fallback for environments without BroadcastChannel — only works for
    // localStorage (sessionStorage doesn't fire cross-tab `storage` events).
    storageListener = (e) => {
      if (e.key !== key || e.storageArea !== (globalThis as { localStorage?: Storage }).localStorage) {
        return;
      }
      applyRemote(e.newValue === null ? initialValue : safeDecode(e.newValue));
    };
    window.addEventListener('storage', storageListener);
  }

  function safeDecode(raw: string): T {
    try {
      return decode(raw);
    } catch (err) {
      onError?.(err, 'read');
      return initialValue;
    }
  }

  // --- Initial load -------------------------------------------------------

  let rawOrPromise: string | null | Promise<string | null> = null;
  try {
    rawOrPromise = adapter.getItem(key);
  } catch (err) {
    onError?.(err, 'read');
  }
  const initialLoadGeneration = localWriteGeneration;
  const ready: Promise<void> =
    rawOrPromise && typeof (rawOrPromise as Promise<unknown>).then === 'function'
      ? (rawOrPromise as Promise<string | null>).then(
          (raw) => {
            if (localWriteGeneration !== initialLoadGeneration) return;
            if (raw !== null) applyRemote(safeDecode(raw));
          },
          (err) => {
            onError?.(err, 'read');
          },
        )
      : (() => {
          const raw = rawOrPromise as string | null;
          if (raw !== null) applyRemote(safeDecode(raw));
          return Promise.resolve();
        })();

  // --- Write path ---------------------------------------------------------

  function flushWrite(): void {
    const current = untrack(get);
    let encoded: string;
    try {
      encoded = encode(current);
    } catch (err) {
      onError?.(err, 'write');
      return;
    }
    try {
      const writeResult = adapter.setItem(key, encoded);
      if (writeResult && typeof (writeResult as Promise<unknown>).then === 'function') {
        (writeResult as Promise<unknown>).catch((err) => {
          onError?.(err, 'write');
        });
      }
    } catch (err) {
      onError?.(err, 'write');
    }
    channel?.postMessage({ type: 'set', raw: encoded });
  }

  const set = ((next: T | ((prev: T) => T)) => {
    setRaw(next as never);
    if (applyingRemote) return;
    localWriteGeneration++;
    if (debounceMs > 0) {
      if (writeTimer !== null) clearTimeout(writeTimer);
      writeTimer = setTimeout(() => {
        writeTimer = null;
        flushWrite();
      }, debounceMs);
    } else {
      flushWrite();
    }
  }) as WriteSignal<T>;

  function clear(): void {
    if (writeTimer !== null) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    localWriteGeneration++;
    try {
      const removeResult = adapter.removeItem(key);
      if (removeResult && typeof (removeResult as Promise<unknown>).then === 'function') {
        (removeResult as Promise<unknown>).catch((err) => {
          onError?.(err, 'clear');
        });
      }
    } catch (err) {
      onError?.(err, 'clear');
    }
    applyRemote(initialValue);
    channel?.postMessage({ type: 'set', raw: null });
  }

  function dispose(): void {
    if (writeTimer !== null) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    channel?.close();
    channel = null;
    if (storageListener && typeof window !== 'undefined') {
      window.removeEventListener('storage', storageListener);
    }
    storageListener = null;
  }

  // Created inside a component or scope: close the BroadcastChannel and
  // storage listener with it. Module-level signals live for the page.
  getCurrentScope()?.addCleanup(dispose);

  const controls: PersistControls = { ready, clear, dispose };
  return Object.assign(
    [get, set, controls] as [ReadSignal<T>, WriteSignal<T>, PersistControls],
    controls,
  );
}
