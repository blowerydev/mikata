/**
 * Signal - reactive primitive value container.
 *
 * Returns a [getter, setter] tuple. The getter is a plain function call
 * (no .value). Reading inside a tracked scope (effect/computed) subscribes
 * automatically. Writing triggers all subscribers.
 */

import {
  type ReactiveNode,
  track,
  clearSubscribers,
  cleanupSources,
  subscribe as linkSource,
  isInsideComputed,
  beginNotify,
  endNotify,
  enqueueSyncListener,
  pushSubscriber,
  popSubscriber,
  reactiveClock,
  NO_NODES,
} from './tracking';
import { scheduleDirty } from './scheduler';
import { registerNode, unregisterNode } from './debug';
import { SIGNAL_BRAND } from './brand';

// The getter carries its node under a module-shared symbol so subscribe()
// can find it on both signal and computed getters. A WeakMap keyed by getter
// would make signals more expensive to create and add ephemeron work to GC.
export const SIGNAL_NODE = Symbol('mikata.signalNode');

export interface SignalOptions<T> {
  /** Optional human-readable label for devtools. */
  label?: string;
  /**
   * Custom equality comparator. Return `true` to treat values as equal and
   * skip notifying subscribers. Pass `false` to notify on every write.
   * Default: `Object.is`.
   */
  equals?: false | ((prev: T, next: T) => boolean);
}

export type ReadSignal<T> = (() => T) & { [SIGNAL_BRAND]: true };
export type WriteSignal<T> = {
  (value: Exclude<T, Function>): void;
  (updater: (prev: T) => T): void;
};
export type Signal<T> = [get: ReadSignal<T>, set: WriteSignal<T>];

export interface SubscribableNode<T> extends ReactiveNode {
  _value: T | undefined;
  _read?(): T;
}

class SignalNode<T> implements SubscribableNode<T> {
  // `_sources` omitted — signals are sources only, never subscribers.
  // `_subscribers` is shared until the first subscriber links.
  _subscribers: ReactiveNode[] = NO_NODES;
  _version = 0;
  _dirty = false;

  constructor(public _value: T) {}

  _dispose(): void {
    if (__DEV__) unregisterNode(this);
    clearSubscribers(this);
  }
}

export function signal<T>(
  initialValue: T,
  labelOrOptions?: string | SignalOptions<T>,
): Signal<T> {
  const label = typeof labelOrOptions === 'string' ? labelOrOptions : labelOrOptions?.label;
  const equals = typeof labelOrOptions === 'object' ? labelOrOptions?.equals : undefined;

  const node = new SignalNode(initialValue);

  if (__DEV__) {
    registerNode(node, 'signal', label, () => node._value);
  }

  const get = (() => {
    track(node);
    return node._value;
  }) as ReadSignal<T>;

  // Brand for isSignal() checks
  (get as any)[SIGNAL_BRAND] = true;
  (get as any)[SIGNAL_NODE] = node;

  const set = ((valueOrUpdater: T | ((prev: T) => T)) => {
    if (__DEV__ && isInsideComputed()) {
      console.warn(
        `[mikata] Writing to a signal inside a computed is a bug. ` +
        `Computed values should be pure derivations with no side effects.`
      );
    }

    const newValue =
      typeof valueOrUpdater === 'function'
        ? (valueOrUpdater as (prev: T) => T)(node._value)
        : valueOrUpdater;

    const same =
      equals === false
        ? false
        : equals
          ? equals(node._value, newValue)
          : Object.is(node._value, newValue);

    if (!same) {
      node._value = newValue;
      node._version++;
      reactiveClock.version++;
      // Notification never runs user code directly: effects only queue into
      // the scheduler, computeds only propagate dirty flags, and `subscribe()`
      // callbacks defer to `endNotify()` via `enqueueSyncListener()`. So
      // `node._subscribers` cannot be mutated mid-loop and needs no `.slice()`.
      const subscribers = node._subscribers;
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
  }) as WriteSignal<T>;

  return [get, set];
}

function readUntracked<T>(node: SubscribableNode<T>): T {
  if (!node._read) return node._value as T;
  pushSubscriber(null);
  try {
    return node._read();
  } finally {
    popSubscriber();
  }
}

/**
 * Subscribe directly to a signal or computed getter without creating an
 * effect node.
 *
 * This is useful for store-style fanout where the callback only needs the
 * changed value and does not need dynamic dependency tracking, cleanup
 * scopes, or microtask scheduler ordering. Use effect() when the callback
 * reads dynamic dependencies or participates in component lifecycle cleanup.
 *
 * `fn` is called immediately with the current value, then synchronously each
 * time the value changes, even inside `batch()`. Accepts both `signal()` and
 * `computed()` getters.
 */
export function subscribe<T>(
  source: ReadSignal<T>,
  fn: (value: T) => void,
): () => void {
  const sourceNode = (source as any)?.[SIGNAL_NODE] as SubscribableNode<T> | undefined;
  if (!sourceNode) {
    throw new TypeError('[mikata] subscribe() expects a signal or computed getter.');
  }

  let disposed = false;
  const isComputed = typeof sourceNode._revalidate === 'function';
  let queued = false;
  let lastVersion = 0;

  // Linked through the same indexed edge helpers as effects so the
  // source's parallel `_subscriberSlots` stay aligned when tracked
  // subscribers and plain listeners share one source.
  const subscriber: ReactiveNode = {
    _sources: [],
    _sourceSlots: [],
    _sourceMarks: [],
    _subscribers: [],
    _version: 0,
    _dirty: false,
    _markDirty() {
      if (disposed) return;
      if (!isComputed) {
        const value = sourceNode._value as T;
        enqueueSyncListener(() => {
          if (!disposed) fn(value);
        });
        return;
      }
      if (queued) return;
      queued = true;
      enqueueSyncListener(() => {
        queued = false;
        if (disposed) return;
        pushSubscriber(null);
        let nextValue: T;
        try {
          nextValue = sourceNode._read!();
        } finally {
          popSubscriber();
        }
        if (sourceNode._version !== lastVersion) {
          lastVersion = sourceNode._version;
          if (!disposed) fn(nextValue);
        }
      });
    },
    _dispose() {
      if (disposed) return;
      disposed = true;
      cleanupSources(subscriber);
    },
  };

  // Link before initial read so computed sources activate and stay linked.
  linkSource(sourceNode, subscriber);
  const initialValue = readUntracked(sourceNode);
  lastVersion = sourceNode._version;
  fn(initialValue);
  return () => subscriber._dispose();
}

export function isSignal(value: unknown): value is ReadSignal<unknown> {
  return (
    typeof value === 'function' && (value as any)[SIGNAL_BRAND] === true
  );
}
