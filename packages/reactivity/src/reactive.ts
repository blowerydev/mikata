/**
 * Reactive - deep Proxy wrapper for objects and arrays.
 *
 * Provides transparent read/write tracking at the property level.
 * Nested objects are lazily wrapped in proxies on access.
 * Shares the same tracking infrastructure as signals.
 */

import {
  type ReactiveNode,
  trackProperty,
  getPropertyNode,
  getPropertyMap,
  isInsideComputed,
  beginNotify,
  endNotify,
  reactiveClock,
} from './tracking';
import { scheduleDirty } from './scheduler';

const REACTIVE_BRAND = Symbol('mikata:reactive');
const RAW_SYMBOL = Symbol('mikata:raw');

const proxyCache = new WeakMap<object, object>();

const ARRAY_REORDERING_METHODS = new Set([
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
]);

function notifyPropertyNode(propNode: ReactiveNode): void {
  propNode._version++;
  reactiveClock.version++;
  const subscribers = propNode._subscribers;
  const len = subscribers.length;
  if (len === 0) return;
  if (len === 1) {
    const sub = subscribers[0]!;
    if (!sub._markDirty) {
      scheduleDirty(sub);
      return;
    }
    beginNotify();
    try {
      sub._markDirty();
    } finally {
      endNotify();
    }
    return;
  }
  beginNotify();
  try {
    for (let i = 0; i < len; i++) {
      const sub = subscribers[i]!;
      if (sub._markDirty) {
        sub._markDirty();
      } else {
        scheduleDirty(sub);
      }
    }
  } finally {
    endNotify();
  }
}

function triggerProperty(target: object, key: PropertyKey): void {
  const propNode = getPropertyNode(target, key);
  if (propNode) notifyPropertyNode(propNode);
  else reactiveClock.version++;
}

/**
 * Notify only the numeric index keys actually tracked on `target` within
 * `[minIndex, maxIndex)`. Avoids O(array.length) string allocations and Map
 * lookups when mutating large arrays whose individual indices aren't tracked.
 */
function triggerArrayIndexRange(target: object, minIndex: number, maxIndex: number): void {
  const depsMap = getPropertyMap(target);
  if (!depsMap || depsMap.size === 0) return;
  for (const [key, propNode] of depsMap) {
    if (typeof key !== 'string') continue;
    const idx = Number(key);
    if (idx >= minIndex && idx < maxIndex && String(idx) === key) {
      notifyPropertyNode(propNode);
    }
  }
}

// Shared per-method mutator wrappers so accessing `arr.push` / `arr.splice`
// never allocates a fresh closure.
const ARRAY_MUTATOR_WRAPPERS: Record<string, Function> = Object.create(null);
for (const methodName of [
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
] as const) {
  const nativeMethod = Array.prototype[methodName] as Function;
  const isReordering = ARRAY_REORDERING_METHODS.has(methodName);
  ARRAY_MUTATOR_WRAPPERS[methodName] = function (this: unknown, ...args: unknown[]) {
    const target = ((this as any)?.[RAW_SYMBOL] ?? this) as unknown[];
    const oldLength = target.length;
    const result = nativeMethod.apply(target, args);
    const newLength = target.length;

    // Notify length, the method itself, and iteration consumers.
    triggerProperty(target, 'length');
    triggerProperty(target, methodName);
    triggerProperty(target, Symbol.iterator);

    if (isReordering) {
      const max = oldLength > newLength ? oldLength : newLength;
      if (max > 0) triggerArrayIndexRange(target, 0, max);
    } else if (methodName === 'push') {
      if (newLength > oldLength) triggerArrayIndexRange(target, oldLength, newLength);
    } else if (methodName === 'pop') {
      if (oldLength > 0) triggerProperty(target, String(oldLength - 1));
    }
    return result;
  };
}

/**
 * Whether `target[key]` can never change, as in a frozen object. A proxy has to
 * return the value itself for it, and throws if its `get` returns anything else.
 */
export function _isFixed(target: object, key: PropertyKey): boolean {
  const property = Object.getOwnPropertyDescriptor(target, key);
  return property?.writable === false && !property.configurable;
}

/**
 * Whether `value` is an array or a plain object, whose properties can be tracked.
 * The methods of `Date`, `Map`, `File`, elements and classes with private fields
 * throw when they are called on a proxy, so those are used as they are.
 */
export function _isPlain(value: object): boolean {
  if (Array.isArray(value)) return true;
  const proto = Object.getPrototypeOf(value) as object | null;
  // One from another window has that window's `Object.prototype`.
  return proto === null || proto === Object.prototype ||
    (Object.getPrototypeOf(proto) === null && Object.hasOwn(proto, 'isPrototypeOf'));
}

function createProxy<T extends object>(target: T): T {
  // Return existing proxy if already created
  const existing = proxyCache.get(target);
  if (existing) return existing as T;

  const isArray = Array.isArray(target);

  const proxy = new Proxy(target, {
    get(target, key, receiver) {
      // Allow access to raw underlying object
      if (key === RAW_SYMBOL) return target;
      if (key === REACTIVE_BRAND) return true;

      // For arrays, return the shared mutator wrapper without allocating.
      if (isArray && typeof key === 'string') {
        const wrapper = ARRAY_MUTATOR_WRAPPERS[key];
        if (wrapper && Reflect.get(target, key, receiver) === (Array.prototype as any)[key]) {
          return wrapper;
        }
      }

      const value = Reflect.get(target, key, receiver);

      // Don't track symbol properties (internal stuff)
      if (typeof key === 'symbol') return value;

      // Track the property read
      trackProperty(target, key);

      // Deep proxy: wrap nested objects lazily
      if (value !== null && typeof value === 'object') {
        const existing = proxyCache.get(value);
        // What is in a frozen object can't be wrapped, see `_isFixed`.
        if (existing) return Object.isExtensible(target) || !_isFixed(target, key) ? existing : value;
        if (_isPlain(value) && !(value as any)[REACTIVE_BRAND] && !_isFixed(target, key)) return createProxy(value);
      }

      return value;
    },

    set(target, key, value, receiver) {
      if (__DEV__ && isInsideComputed() && typeof key !== 'symbol') {
        console.warn(
          `[mikata] Writing to reactive property "${String(key)}" inside a computed is a bug. ` +
          `Computed values should be pure derivations with no side effects.`
        );
      }

      const hadKey = Object.prototype.hasOwnProperty.call(target, key);
      const oldValue = Reflect.get(target, key, receiver);

      // Unwrap reactive values before storing
      if (value !== null && typeof value === 'object' && (value as any)[RAW_SYMBOL]) {
        value = (value as any)[RAW_SYMBOL];
      }

      const result = Reflect.set(target, key, value, receiver);

      if (!Object.is(oldValue, value)) {
        triggerProperty(target, key);

        // For arrays, setting an index may change length
        if (isArray && typeof key === 'string' && !isNaN(Number(key))) {
          triggerProperty(target, 'length');
        }
      }

      // A brand-new key changes the iteration shape (Object.keys, spread,
      // for..in). Fire even if the value matches an old undefined slot,
      // since iteration sees the key, not the value.
      if (!hadKey) {
        triggerProperty(target, Symbol.iterator);
      }

      return result;
    },

    deleteProperty(target, key) {
      const hadKey = Object.prototype.hasOwnProperty.call(target, key);
      const result = Reflect.deleteProperty(target, key);
      if (hadKey) {
        triggerProperty(target, key);
        // Removing a key changes iteration shape too.
        triggerProperty(target, Symbol.iterator);
      }
      return result;
    },

    has(target, key) {
      trackProperty(target, key);
      return Reflect.has(target, key);
    },

    ownKeys(target) {
      // Track iteration - anyone iterating should re-run when keys change
      trackProperty(target, Symbol.iterator);
      return Reflect.ownKeys(target);
    },
  });

  proxyCache.set(target, proxy);
  return proxy as T;
}

/**
 * Create a deeply reactive proxy around an object or array.
 * Reads are tracked, writes trigger subscribers.
 *
 * Usage:
 *   const state = reactive({ count: 0, items: ['a'] });
 *   state.count++;          // triggers effects reading state.count
 *   state.items.push('b');  // triggers effects reading state.items.length or iterating it
 *
 * Only arrays and plain objects in it are wrapped. A `Date`, `Map`, element or
 * instance of a class is returned as it is: replace it to trigger updates. So is
 * what is in a frozen object.
 */
export function reactive<T extends object>(target: T): T {
  if ((target as any)[REACTIVE_BRAND]) {
    return target; // Already reactive
  }
  // An instance of a class that is passed in itself is meant to be reactive.
  if (!_isPlain(target) && Object.prototype.toString.call(target) !== '[object Object]') {
    if (__DEV__) {
      console.warn(
        `[mikata] reactive() can't track what is in a ${target.constructor?.name ?? 'built-in object'}, ` +
        'and returned it as it is. Keep it in a signal(), and set a new one to update.'
      );
    }
    return target;
  }
  return createProxy(target);
}

/**
 * Get the raw (non-reactive) underlying object from a reactive proxy.
 */
export function toRaw<T extends object>(proxy: T): T {
  return (proxy as any)[RAW_SYMBOL] ?? proxy;
}

export function isReactive(value: unknown): boolean {
  return (
    value !== null &&
    typeof value === 'object' &&
    (value as any)[REACTIVE_BRAND] === true
  );
}
