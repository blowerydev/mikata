/**
 * Fine-grained equality selector. Given a source signal-like getter, returns
 * a function `isSelected(key)` that is `true` only when `source()` equals
 * `key`. Any subscriber that reads `isSelected(k)` will only be re-run when
 * the source transitions INTO or OUT OF `k` - not on every source change.
 *
 * Intended for list-row selection, tab highlighting, route matching, and
 * similar patterns where a single shared value decides which of N items is
 * "active". A naive `source() === row.id` read inside each row's renderEffect
 * causes O(n) effect re-runs on every change; `createSelector` collapses that
 * to O(1) per transition (for the default `===` equals; see below).
 *
 * Generics: `T` is the source value type; `U` is the query-key type (defaults
 * to `T`). A custom `equals(key, sourceValue)` lets callers query keys of a
 * different shape than the source - e.g. matching numeric keys against
 * `{id}` objects.
 *
 * Performance: with the default equals, selection changes are O(1) - we look
 * up only the prev and next buckets. With a custom `equals` we must iterate
 * every registered key on each source change to ask which flipped, so the
 * work is O(k) where k = keys with live subscribers. Still avoids re-running
 * effects whose selection didn't actually change.
 *
 * The selection updates during the flush, so `isSelected()` read right after
 * a write still returns the previous answer. Write inside `batch()` or call
 * `flushSync()` first when the new one is needed immediately.
 */

import {
  type ReactiveNode,
  getCurrentSubscriber,
  cleanupSources,
  cleanupStaleSources,
  cleanupPropertySources,
  beginDependencyTracking,
  subscribe,
  pushSubscriber,
  popSubscriber,
  NO_NODES,
} from './tracking';
import { scheduleDirty } from './scheduler';
import { getCurrentScope, type Scope } from './scope';

const noop = (): void => {};

const DEFAULT_EQUALS = <U, T>(a: U, b: T): boolean =>
  (a as unknown) === (b as unknown);

export function createSelector<T, U = T>(
  source: () => T,
  equals: (key: U, sourceValue: T) => boolean = DEFAULT_EQUALS,
): (key: U) => boolean {
  // One fake source-node per distinct key queried. Subscribers track the
  // bucket they care about via the standard _sources/_subscribers edges,
  // so cleanupStaleSources after each re-run drops stale links.
  const buckets = new Map<U, ReactiveNode>();
  let currentValue: T;
  const isDefaultEquals = equals === DEFAULT_EQUALS;

  const notifyBucket = (key: U): void => {
    const bucket = buckets.get(key);
    if (!bucket) return;
    // Bump version so subscribers' _sourceVersions check sees a change
    // and doesn't short-circuit the re-run.
    bucket._version++;
    for (let i = 0; i < bucket._subscribers.length; i++) {
      const sub = bucket._subscribers[i]!;
      if (sub._markDirty) sub._markDirty();
      else scheduleDirty(sub);
    }
  };

  // Lazy-GC empty buckets so long-running apps that rotate keys don't grow
  // the bucket map unboundedly.
  const pruneIfEmpty = (key: U, bucket: ReactiveNode): boolean => {
    if (bucket._subscribers.length === 0) {
      buckets.delete(key);
      return true;
    }
    return false;
  };

  const owner = getCurrentScope();
  let disposed = false;
  const watcher: ReactiveNode & { _owner: Scope | null } = {
    _sources: [],
    _sourceSlots: [],
    _sourceMarks: [],
    _subscribers: [],
    _version: 0,
    _dirty: false,
    // Selection flips drive DOM bindings (row classes, aria-selected), so
    // run in the render lane: user effects queued in the same flush then
    // observe the updated DOM, same as a plain renderEffect would give them.
    _priority: 'render',
    // Errors thrown by `source` route to the creating scope's handler.
    _owner: owner,
    _run() {
      const trackEpoch = beginDependencyTracking();
      cleanupPropertySources(watcher);
      watcher._hasPropertyDeps = false;
      pushSubscriber(watcher, trackEpoch);
      let nextValue: T;
      try {
        nextValue = source();
      } finally {
        popSubscriber();
        cleanupStaleSources(watcher, trackEpoch);
      }
      if (Object.is(currentValue, nextValue)) return;
      const prev = currentValue;
      currentValue = nextValue;
      if (isDefaultEquals) {
        // Fast path: the winning key IS the source value. Just look up
        // the two buckets whose selected-state flipped.
        notifyBucket(prev as unknown as U);
        notifyBucket(nextValue as unknown as U);
      } else {
        // Custom equals: iterate every known key and re-check. Prune empty
        // buckets as we go so disposed scopes don't inflate the iteration.
        for (const [key, bucket] of buckets) {
          if (pruneIfEmpty(key, bucket)) continue;
          const wasSelected = equals(key, prev);
          const isNowSelected = equals(key, nextValue);
          if (wasSelected !== isNowSelected) notifyBucket(key);
        }
      }
    },
    _markDirty() {
      scheduleDirty(watcher);
    },
    _dispose() {
      if (disposed) return;
      disposed = true;
      watcher._run = undefined;
      watcher._dirty = false;
      cleanupSources(watcher);
      cleanupPropertySources(watcher);
      buckets.clear();
    },
  };

  // Prime initial value without firing notifications.
  const initialTrackEpoch = beginDependencyTracking();
  pushSubscriber(watcher, initialTrackEpoch);
  try {
    currentValue = source();
  } finally {
    popSubscriber();
    cleanupStaleSources(watcher, initialTrackEpoch);
  }

  // Owned like an effect: without this the watcher stays subscribed to
  // `source` after the component that created the selector unmounts.
  owner?.addChild(watcher);

  // Buckets whose subscribers were all disposed are swept whenever the map
  // doubles, so rotating through keys (paged tables, virtual lists) keeps
  // the map proportional to the live subscribers. Amortized O(1).
  let sweepAt = 64;
  const sweepEmptyBuckets = (): void => {
    for (const [key, bucket] of buckets) pruneIfEmpty(key, bucket);
    sweepAt = Math.max(64, buckets.size * 2);
  };

  return (key: U): boolean => {
    const sub = getCurrentSubscriber();
    if (sub) {
      let bucket = buckets.get(key);
      if (!bucket) {
        if (buckets.size >= sweepAt) sweepEmptyBuckets();
        // One bucket per queried key (a row, in list selection), so keep it
        // minimal: buckets are sources only and have nothing to dispose.
        bucket = {
          _subscribers: NO_NODES,
          _version: 0,
          _dirty: false,
          _dispose: noop,
        };
        buckets.set(key, bucket);
      }
      subscribe(bucket, sub);
    }
    return equals(key, currentValue);
  };
}
