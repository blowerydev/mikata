/**
 * createStore - higher-level reactive state management.
 *
 * Returns a reactive state proxy and a `setState` updater. In dev mode,
 * direct writes or deletions in it and its nested plain objects and arrays log
 * an error and throw instead of silently bypassing `setState`.
 */

import { _isFixed, _isPlain, reactive } from '@mikata/reactivity';

export type SetStoreFunction<T extends object> = {
  (updater: Partial<T> | ((draft: T) => void)): void;
};

/**
 * Clone plain objects and arrays while preserving non-cloneable values
 * (functions, symbols, class instances, DOM nodes) by reference instead of
 * throwing DataCloneError like `structuredClone()`.
 */
function safeClone<T>(value: T, seen = new WeakMap<object, unknown>()): T {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value as object)) return seen.get(value as object) as T;

  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (let i = 0; i < value.length; i++) {
      copy[i] = safeClone(value[i], seen);
    }
    return copy as unknown as T;
  }

  if (value instanceof Date) return new Date(value.getTime()) as unknown as T;
  if (value instanceof RegExp) return new RegExp(value.source, value.flags) as unknown as T;
  if (value instanceof Map) {
    const copy = new Map();
    seen.set(value, copy);
    for (const [k, v] of value.entries()) copy.set(safeClone(k, seen), safeClone(v, seen));
    return copy as unknown as T;
  }
  if (value instanceof Set) {
    const copy = new Set();
    seen.set(value, copy);
    for (const v of value.values()) copy.add(safeClone(v, seen));
    return copy as unknown as T;
  }

  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    // Class instances, DOM nodes, etc. — preserve by reference.
    return value;
  }

  const copy: Record<PropertyKey, unknown> = proto === null ? Object.create(null) : {};
  seen.set(value as object, copy);
  for (const key of Reflect.ownKeys(value as object)) {
    copy[key] = safeClone((value as Record<PropertyKey, unknown>)[key], seen);
  }
  return copy as T;
}

const readonlyCache = new WeakMap<object, object>();

function wrapReadOnly<T extends object>(target: T): T {
  const cached = readonlyCache.get(target);
  if (cached) return cached as T;

  const proxy = new Proxy(target, {
    get(obj, key, receiver) {
      const value = Reflect.get(obj, key, receiver);
      if (typeof key === 'symbol' || value === null || typeof value !== 'object') {
        return value;
      }
      return _isPlain(value) && !_isFixed(obj, key) ? wrapReadOnly(value) : value;
    },
    set(_target, key) {
      console.error(
        `[mikata] Direct mutation of store property "${String(key)}" is not allowed. ` +
        `Use the setState function instead.`
      );
      return false;
    },
    deleteProperty(_target, key) {
      console.error(
        `[mikata] Direct deletion of store property "${String(key)}" is not allowed. ` +
        `Use the setState function instead.`
      );
      return false;
    },
  });

  readonlyCache.set(target, proxy);
  return proxy as T;
}

/**
 * Create a managed reactive store.
 *
 * Usage:
 *   const [store, setStore] = createStore({ count: 0, user: { name: 'Alice' } });
 *   setStore(s => { s.count++; });
 *   setStore({ count: 5 });
 */
export function createStore<T extends object>(
  initial: T
): [state: Readonly<T>, setState: SetStoreFunction<T>] {
  if (__DEV__) {
    if (initial === null || typeof initial !== 'object') {
      throw new Error(
        `[mikata] createStore() expects a plain object, got ${initial === null ? 'null' : typeof initial}.`
      );
    }
    if (Array.isArray(initial)) {
      console.warn(
        `[mikata] createStore() was called with an array. ` +
        `Consider wrapping it in an object: createStore({ items: [...] }).`
      );
    }
  }

  const internal = reactive(safeClone(initial));

  // Dev only: reject direct writes/deletions at any depth. Returning false
  // from a trap makes the write throw a TypeError in strict mode.
  const state = typeof __DEV__ !== 'undefined' && __DEV__
    ? wrapReadOnly(internal)
    : internal;

  function setState(updater: Partial<T> | ((draft: T) => void)): void {
    // Signal/proxy writes auto-batch on the microtask queue, so avoid wrapping
    // every `setState` in synchronous `batch()` — back-to-back `setState` calls
    // now coalesce into one flush instead of flushing synchronously per call.
    if (typeof updater === 'function') {
      (updater as (draft: T) => void)(internal);
    } else {
      const partial = updater as Partial<T>;
      for (const key of Object.keys(partial) as (keyof T)[]) {
        (internal as any)[key] = partial[key];
      }
    }
  }

  return [state as Readonly<T>, setState];
}
