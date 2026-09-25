/**
 * Computed - lazy, cached, pull-based derived value.
 *
 * Only recomputes when dependencies change AND when read.
 * Returns a getter function consistent with signal getters.
 */

import {
  type ReactiveNode,
  track,
  cleanupSources,
  cleanupStaleSources,
  cleanupPropertySources,
  clearSubscribers,
  beginDependencyTracking,
  pushSubscriber,
  popSubscriber,
  setInsideComputed,
  NO_NODES,
  NO_NUMBERS,
} from './tracking';
import { scheduleDirty } from './scheduler';
import { registerNode, unregisterNode } from './debug';
import type { ReadSignal } from './signal';
import { SIGNAL_BRAND } from './brand';

declare const __DEV__: boolean;

/**
 * State and behavior of one computed. Methods live on the prototype rather
 * than as per-instance closures: a chain of computeds revalidates through
 * `_revalidate`/`update` recursively, and shared methods keep those call
 * sites monomorphic (and each computed cheaper to create).
 */
class ComputedNode<T> implements ReactiveNode {
  // Edge lists start shared and empty; the first link allocates them.
  _sources: ReactiveNode[] = NO_NODES;
  _sourceSlots: number[] = NO_NUMBERS;
  _sourceMarks: number[] = NO_NUMBERS;
  _subscribers: ReactiveNode[] = NO_NODES;
  _version = 0;
  _dirty = true;
  _hasPropertyDeps?: boolean;

  _value: T | undefined = undefined;
  _initialized = false;
  _computing = false;
  // If fn() throws, cache the error and re-throw on every read until sources
  // change - otherwise subsequent reads would silently return the stale value.
  _error: unknown = undefined;
  _hasError = false;
  // Source versions observed by the last evaluation, parallel to
  // `_sources`. Lets a dirty computed skip re-running `fn` when every
  // source revalidated to the version it already saw (e.g. an upstream
  // computed recomputed to the same value).
  _sourceVersions: number[] = [];

  constructor(readonly _fn: () => T) {}

  _recompute(): boolean {
    if (__DEV__ && this._computing) {
      throw new Error(
        `[mikata] Circular dependency detected in computed. ` +
        `A computed value is reading itself during its own evaluation.`
      );
    }
    this._computing = true;
    const trackEpoch = beginDependencyTracking();
    cleanupPropertySources(this);
    this._hasPropertyDeps = false;
    pushSubscriber(this, trackEpoch);
    if (__DEV__) setInsideComputed(true);
    // Leaving the error state is a change even when the value matches the
    // one cached before the error: readers saw a throw in between.
    const recovering = this._hasError;
    try {
      const newValue = this._fn();
      this._hasError = false;
      this._error = undefined;
      if (!this._initialized || recovering || !Object.is(this._value, newValue)) {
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
      if (__DEV__) setInsideComputed(false);
      popSubscriber();
      cleanupStaleSources(this, trackEpoch);
      this._computing = false;
      const sources = this._sources;
      const versions = this._sourceVersions;
      versions.length = sources.length;
      for (let i = 0; i < sources.length; i++) {
        versions[i] = sources[i]!._version;
      }
    }
  }

  /**
   * Bring the value up to date. Revalidates computed sources first, then
   * re-runs `fn` only if one of them actually changed. Reactive-proxy
   * property deps aren't versioned, so their presence forces a re-run.
   */
  _update(): boolean {
    // A cached error is retried whenever we're dirty: a source may have
    // recovered to the same version-less state it had before throwing.
    if (!this._initialized || this._hasPropertyDeps || this._hasError) {
      return this._recompute();
    }
    const sources = this._sources;
    const versions = this._sourceVersions;
    for (let i = 0; i < sources.length; i++) {
      try {
        sources[i]!._revalidate?.();
      } catch {
        // An upstream computed threw. Re-run `fn` so the error is read
        // through our own getter and cached here; returning early would
        // leave this node serving its pre-error value on the next read.
        return this._recompute();
      }
    }
    if (sources.length !== versions.length) return this._recompute();
    for (let i = 0; i < sources.length; i++) {
      if (sources[i]!._version !== versions[i]) return this._recompute();
    }
    return false;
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
    if (this._dirty || !this._initialized) {
      try {
        return this._update();
      } finally {
        this._dirty = false;
      }
    }
    return false;
  }

  _read(): T {
    track(this);
    if (this._dirty || !this._initialized) {
      try {
        this._update();
      } finally {
        this._dirty = false;
      }
    }
    if (this._hasError) throw this._error;
    return this._value as T;
  }

  _dispose(): void {
    unregisterNode(this);
    cleanupSources(this);
    cleanupPropertySources(this);
    clearSubscribers(this);
  }
}

export function computed<T>(fn: () => T, label?: string): ReadSignal<T> {
  const node = new ComputedNode(fn);

  if (__DEV__) {
    registerNode(node, 'computed', label, () => node._value);
  }

  const get = (() => node._read()) as ReadSignal<T>;
  (get as any)[SIGNAL_BRAND] = true;

  return get;
}
