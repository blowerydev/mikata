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
  getCurrentSubscriber,
  isInsideComputed,
  NO_NODES,
} from './tracking';
import { scheduleDirty } from './scheduler';
import { registerNode, unregisterNode } from './debug';
import { SIGNAL_BRAND } from './brand';

// The getter carries its node under a module-private symbol so subscribe()
// can find it. A WeakMap keyed by getter would make signals more expensive
// to create and add ephemeron work to every GC.
const SIGNAL_NODE = Symbol('mikata.signalNode');

export type ReadSignal<T> = (() => T) & { [SIGNAL_BRAND]: true };
export type WriteSignal<T> = {
  (value: T): void;
  (updater: (prev: T) => T): void;
};
export type Signal<T> = [get: ReadSignal<T>, set: WriteSignal<T>];

interface SignalNode<T> extends ReactiveNode {
  _value: T;
}

export function signal<T>(initialValue: T, label?: string): Signal<T> {
  const node: SignalNode<T> = {
    _value: initialValue,
    // `_sources` omitted — signals are sources only, never subscribers.
    // `_subscribers` is shared until the first subscriber links.
    _subscribers: NO_NODES,
    _version: 0,
    _dirty: false,
    _dispose() {
      unregisterNode(this);
      clearSubscribers(this);
    },
  };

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

    if (!Object.is(node._value, newValue)) {
      node._value = newValue;
      node._version++;
      // Snapshot before notifying so subscribers can unsubscribe during
      // callbacks without shifting later subscribers out of this update.
      // A subscriber disposed mid-loop is still visited, but that is a
      // no-op: disposed effects have no `_run` (scheduleDirty ignores
      // them) and `subscribe()` listeners check their own `disposed` flag.
      const subscribers = node._subscribers.slice();
      for (let i = 0; i < subscribers.length; i++) {
        const sub = subscribers[i]!;
        if (sub._markDirty) {
          sub._markDirty();
        } else {
          scheduleDirty(sub);
        }
      }
    }
  }) as WriteSignal<T>;

  return [get, set];
}

/**
 * Subscribe directly to a signal without creating an effect node.
 *
 * This is useful for store-style fanout where the callback only needs the
 * changed signal value and does not need dependency tracking, cleanup scopes,
 * or scheduler ordering. Use effect() when the callback reads dynamic
 * dependencies or participates in component lifecycle cleanup.
 *
 * `fn` is called immediately with the current value, then synchronously each
 * time the value changes, even inside `batch()`. Only signal getters are
 * accepted; passing a computed throws.
 */
export function subscribe<T>(
  source: ReadSignal<T>,
  fn: (value: T) => void,
): () => void {
  const sourceNode = (source as any)?.[SIGNAL_NODE] as SignalNode<T> | undefined;
  if (!sourceNode) {
    throw new TypeError('[mikata] subscribe() expects a signal getter.');
  }

  let disposed = false;
  // Linked through the same indexed edge helpers as effects so the
  // source's parallel `_subscriberSlots` stay aligned when tracked
  // subscribers and plain listeners share one signal.
  const subscriber: ReactiveNode = {
    _sources: [],
    _sourceSlots: [],
    _sourceMarks: [],
    _subscribers: [],
    _version: 0,
    _dirty: false,
    _markDirty() {
      if (!disposed) fn(sourceNode._value);
    },
    _dispose() {
      if (disposed) return;
      disposed = true;
      cleanupSources(subscriber);
    },
  };

  linkSource(sourceNode, subscriber);
  fn(sourceNode._value);
  return () => subscriber._dispose();
}

export function isSignal(value: unknown): value is ReadSignal<unknown> {
  return (
    typeof value === 'function' && (value as any)[SIGNAL_BRAND] === true
  );
}
