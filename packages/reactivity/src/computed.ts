/**
 * Computed - lazy, cached, pull-based derived value.
 *
 * Only recomputes when dependencies change AND when read.
 * Returns a getter function consistent with signal getters.
 */

import {
  type ReactiveNode,
  track,
  subscribe as linkSource,
  cleanupSources,
  cleanupStaleSources,
  clearSubscribers,
  beginDependencyTracking,
  pushSubscriber,
  popSubscriber,
  setInsideComputed,
  reactiveClock,
  NO_NODES,
  NO_NUMBERS,
} from './tracking';
import { scheduleDirty } from './scheduler';
import { registerNode, unregisterNode } from './debug';
import { getCurrentScope } from './scope';
import { SIGNAL_NODE, type ReadSignal, type SignalOptions } from './signal';
import { SIGNAL_BRAND } from './brand';

export type ComputedOptions<T> = SignalOptions<T>;

/**
 * State and behavior of one computed. Methods live on the prototype rather
 * than as per-instance closures: a chain of computeds revalidates through
 * `_revalidate`/`_update` recursively, and shared methods keep those call
 * sites monomorphic (and each computed cheaper to create).
 *
 * Subscription lifecycle (zero-leak pull/push):
 * - While `_subscribers.length === 0`, the computed is NOT linked into its
 *   sources' `_subscribers` lists, so longer-lived signals do not retain it.
 *   It still caches its last value and checks `_observedSources` versions on
 *   standalone reads so repeated reads don't recompute unnecessarily.
 * - When the first subscriber links (`_onSubscribed`), the computed links
 *   itself into its observed sources so changes push dirty flags downstream.
 * - When the last subscriber unlinks (`_onUnsubscribed`), it unlinks from
 *   every source (cascading up to upstream computeds), releasing all back-
 *   references immediately.
 */
class ComputedNode<T> implements ReactiveNode {
  // Edge lists start shared and empty; the first link allocates them.
  _sources: ReactiveNode[] = NO_NODES;
  _sourceSlots: number[] = NO_NUMBERS;
  _sourceMarks: number[] = NO_NUMBERS;
  _subscribers: ReactiveNode[] = NO_NODES;
  _version = 0;
  _dirty = true;

  _value: T | undefined = undefined;
  _initialized = false;
  _computing = false;
  _linked = false;
  // If fn() throws, cache the error and re-throw on every read until sources
  // change - otherwise subsequent reads would silently return the stale value.
  _error: unknown = undefined;
  _hasError = false;
  // Forward-only list of sources and their observed versions from the last
  // evaluation. Kept even when unlinked so standalone reads can cache-hit
  // without holding back-references from sources to this node. Lazily
  // allocated on first evaluation / unlink.
  _observedSources: ReactiveNode[] = NO_NODES;
  _sourceVersions: number[] = NO_NUMBERS;
  _checkedVersion = -1;
  _observeOnly = false;
  _observedCount = 0;

  constructor(
    readonly _fn: () => T,
    readonly _equals?: false | ((prev: T, next: T) => boolean),
  ) {}

  _recordObserved(source: ReactiveNode): void {
    const count = this._observedCount;
    const observed = this._observedSources;
    if (observed === NO_NODES) {
      this._observedSources = [source];
      this._observedCount = 1;
      return;
    }
    if (count > 0 && count <= 16) {
      for (let i = 0; i < count; i++) {
        if (observed[i] === source) return;
      }
    }
    observed[count] = source;
    this._observedCount = count + 1;
  }

  _recompute(): boolean {
    if (__DEV__ && this._computing) {
      throw new Error(
        `[mikata] Circular dependency detected in computed. ` +
        `A computed value is reading itself during its own evaluation.`
      );
    }
    this._computing = true;
    const evalVersion = reactiveClock.version;
    const observeOnly = this._subscribers.length === 0;
    this._observeOnly = observeOnly;
    if (observeOnly) this._observedCount = 0;
    const trackEpoch = beginDependencyTracking();
    pushSubscriber(this, trackEpoch);
    const wasInsideComputed = __DEV__ ? setInsideComputed(true) : false;
    // Leaving the error state is a change even when the value matches the
    // one cached before the error: readers saw a throw in between.
    const recovering = this._hasError;
    try {
      const newValue = this._fn();
      this._hasError = false;
      this._error = undefined;
      const same =
        !this._initialized || recovering
          ? false
          : this._equals === false
            ? false
            : this._equals
              ? this._equals(this._value as T, newValue)
              : Object.is(this._value, newValue);
      if (!same) {
        this._value = newValue;
        this._version++;
        this._initialized = true;
        return true;
      }
      this._initialized = true;
      return false;
    } catch (e) {
      this._hasError = true;
      this._error = e;
      this._initialized = true;
      // Throwing is an observable change: bump the version so downstream
      // computeds and effects re-read (and rethrow) instead of treating
      // their cached value as current.
      this._version++;
      throw e;
    } finally {
      if (__DEV__) setInsideComputed(wasInsideComputed);
      popSubscriber();
      this._computing = false;
      this._observeOnly = false;
      if (observeOnly) {
        const count = this._observedCount;
        const observed = this._observedSources;
        if (count === 0) {
          if (observed !== NO_NODES) observed.length = 0;
          if (this._sourceVersions.length > 0) this._sourceVersions.length = 0;
        } else {
          observed.length = count;
          let versions = this._sourceVersions;
          if (versions === NO_NUMBERS) {
            versions = new Array<number>(count);
            this._sourceVersions = versions;
          } else {
            versions.length = count;
          }
          for (let i = 0; i < count; i++) {
            versions[i] = observed[i]!._version;
          }
        }
        // In case anything linked us before `_observeOnly`, ensure clean state.
        if (this._sources.length > 0) cleanupSources(this);
        this._linked = false;
        this._checkedVersion = evalVersion;
      } else {
        cleanupStaleSources(this, trackEpoch);
        const sources = this._sources;
        const len = sources.length;
        if (len === 0) {
          if (this._sourceVersions.length > 0) this._sourceVersions.length = 0;
        } else {
          let versions = this._sourceVersions;
          if (versions === NO_NUMBERS) {
            versions = new Array<number>(len);
            this._sourceVersions = versions;
          } else {
            versions.length = len;
          }
          for (let i = 0; i < len; i++) {
            versions[i] = sources[i]!._version;
          }
        }
        if (this._subscribers.length === 0) {
          if (len > 0) {
            let observed = this._observedSources;
            if (observed === NO_NODES) {
              observed = new Array<ReactiveNode>(len);
              this._observedSources = observed;
            } else {
              observed.length = len;
            }
            for (let i = 0; i < len; i++) observed[i] = sources[i]!;
          }
          cleanupSources(this);
          this._linked = false;
        } else {
          this._linked = true;
        }
        this._checkedVersion = evalVersion;
      }
    }
  }

  /**
   * Bring the value up to date. Revalidates computed sources first, then
   * re-runs `fn` only if one of them actually changed.
   */
  _update(forceOnError = true): boolean {
    if (!this._initialized || (forceOnError && this._hasError)) {
      return this._recompute();
    }
    const sources = this._linked ? this._sources : this._observedSources;
    const versions = this._sourceVersions;
    const len = sources.length;
    if (len !== versions.length) return this._recompute();
    for (let i = 0; i < len; i++) {
      const src = sources[i]!;
      if (src._revalidate) {
        try {
          if (src._revalidate()) return this._recompute();
        } catch {
          // An upstream computed threw. Re-run `fn` so the error is read
          // through our own getter and cached here; returning early would
          // leave this node serving its pre-error value on the next read.
          return this._recompute();
        }
      }
      if (src._version !== versions[i]) return this._recompute();
    }
    return false;
  }

  _onSubscribed(): void {
    if (this._linked) return;
    if (!this._initialized) {
      this._dirty = true;
      return;
    }
    // Re-link into our observed sources so push notifications flow again.
    // Mark dirty so the next read/revalidation catches any change that
    // occurred while unlinked.
    const observed = this._observedSources;
    if (observed.length > 0) {
      for (let i = 0; i < observed.length; i++) {
        linkSource(observed[i]!, this);
      }
      this._linked = true;
    }
    this._dirty = true;
    this._checkedVersion = -1;
  }

  _onUnsubscribed(): void {
    if (!this._linked) return;
    this._linked = false;
    this._dirty = true;
    this._checkedVersion = -1;
    // Snapshot `_sources` into `_observedSources` before unlinking so
    // standalone reads after deactivation can still check source versions.
    const sources = this._sources;
    const len = sources.length;
    if (len > 0) {
      let observed = this._observedSources;
      if (observed === NO_NODES) {
        observed = new Array<ReactiveNode>(len);
        this._observedSources = observed;
      } else {
        observed.length = len;
      }
      for (let i = 0; i < len; i++) observed[i] = sources[i]!;
    } else if (this._observedSources.length > 0) {
      this._observedSources.length = 0;
    }
    cleanupSources(this);
  }

  _markDirty(): void {
    if (this._dirty) return;
    this._dirty = true;
    const subscribers = this._subscribers;
    for (let i = 0; i < subscribers.length; i++) {
      const sub = subscribers[i]!;
      if (sub._markDirty) {
        sub._markDirty();
      } else {
        scheduleDirty(sub);
      }
    }
  }

  _revalidate(): boolean {
    if (this._initialized && !this._dirty && this._checkedVersion === reactiveClock.version) {
      return false;
    }
    if (!this._initialized || this._dirty || !this._linked) {
      const evalVersion = reactiveClock.version;
      try {
        const changed = this._update(this._linked);
        this._checkedVersion = evalVersion;
        return changed;
      } finally {
        this._dirty = false;
      }
    }
    return false;
  }

  _read(): T {
    track(this);
    if (
      !this._initialized ||
      this._dirty ||
      (!this._linked && this._checkedVersion !== reactiveClock.version)
    ) {
      const evalVersion = reactiveClock.version;
      try {
        this._update(this._linked);
        this._checkedVersion = evalVersion;
      } finally {
        this._dirty = false;
      }
    }
    if (this._hasError) throw this._error;
    return this._value as T;
  }

  _dispose(): void {
    if (__DEV__) unregisterNode(this);
    this._linked = false;
    this._observeOnly = false;
    this._checkedVersion = -1;
    if (this._observedSources.length > 0) this._observedSources.length = 0;
    if (this._sourceVersions.length > 0) this._sourceVersions.length = 0;
    cleanupSources(this);
    clearSubscribers(this);
  }
}

export function computed<T>(
  fn: () => T,
  labelOrOptions?: string | ComputedOptions<T>,
): ReadSignal<T> {
  const label = typeof labelOrOptions === 'string' ? labelOrOptions : labelOrOptions?.label;
  const equals = typeof labelOrOptions === 'object' ? labelOrOptions?.equals : undefined;
  const node = new ComputedNode(fn, equals);

  if (__DEV__) {
    registerNode(node, 'computed', label, () => node._value);
    const owner = getCurrentScope();
    if (owner) {
      owner.addCleanup(() => unregisterNode(node));
    }
  }

  const get = (() => node._read()) as ReadSignal<T>;
  (get as any)[SIGNAL_BRAND] = true;
  (get as any)[SIGNAL_NODE] = node;

  return get;
}
