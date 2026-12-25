/**
 * Effect - reactive side effect that re-runs when dependencies change.
 *
 * One effect API to rule them all. The optional return value is a cleanup
 * function that runs before each re-execution and on disposal.
 *
 * renderEffect is the same but scheduled in the render lane: within a
 * flush, all render effects run before any user effects. This is an
 * ordering guarantee relative to other effects, not a browser paint
 * deadline — flushes happen at microtask timing.
 */

import {
  type ReactiveNode,
  cleanupSources,
  cleanupStaleSources,
  cleanupPropertySources,
  clearSubscribers,
  beginDependencyTracking,
  pushSubscriber,
  popSubscriber,
  NO_NODES,
  NO_NUMBERS,
} from './tracking';
import { scheduleDirty, flushSync } from './scheduler';
import {
  getCurrentScope,
  enterRunScope,
  restoreScopeState,
  type Scope,
} from './scope';
import { registerNode, recordEffectRun, unregisterNode } from './debug';
import { beginLeakFrame, endLeakFrame } from './leak-detector';

/**
 * One effect or render effect. Methods live on the prototype rather than
 * as per-instance closures: compiled templates create an effect per
 * dynamic binding, so per-effect allocation adds up on every list row.
 */
class EffectNode implements ReactiveNode {
  // Edge lists start shared and empty; the first link allocates them.
  // Effects are never sources, so `_subscribers` stays empty.
  _sources: ReactiveNode[] = NO_NODES;
  _sourceSlots: number[] = NO_NUMBERS;
  _sourceMarks: number[] = NO_NUMBERS;
  _subscribers: ReactiveNode[] = NO_NODES;
  _version = 0;
  _dirty = false;
  _hasPropertyDeps = false;
  _priority: 'render' | 'user';
  _cleanup: (() => void) | void = undefined;
  /**
   * Version snapshot used to skip effect re-runs when computed sources
   * revalidate to the same value. The one-source case is kept in scalar
   * fields because it is the hot path for DOM bindings and fanout effects;
   * multi-source effects lazily allocate the Map.
   */
  _singleSource: ReactiveNode | undefined = undefined;
  _singleSourceVersion: number | undefined = undefined;
  _sourceVersions: Map<ReactiveNode, number> | undefined = undefined;
  /**
   * Owns what one run creates: nested effects, child scopes and
   * `onCleanup` callbacks. Reset before every re-run and disposed with
   * the effect. Allocated the first time a run registers something, so
   * plain DOM bindings never pay for it.
   */
  _runScope: Scope | null = null;
  /** Cleared on dispose; the scheduler skips nodes without a `_run`. */
  declare _run: (() => void) | undefined;

  constructor(
    readonly _fn: () => void | (() => void),
    readonly _isRender: boolean,
    /**
     * The scope that owned this effect at creation time: the parent of
     * its run scope, so `inject()` and error handlers resolve the same on
     * scheduler-driven re-runs as on the first (synchronous) run.
     */
    readonly _owner: Scope | null,
    readonly _label: string | undefined,
  ) {
    this._priority = _isRender ? 'render' : 'user';
  }

  /** Call the returned cleanup once, even if it throws. */
  _runCleanup(): void {
    const cleanup = this._cleanup;
    if (!cleanup) return;
    this._cleanup = undefined;
    cleanup();
  }

  _dispose(): void {
    unregisterNode(this);
    this._run = undefined;
    this._dirty = false;
    try {
      try {
        this._runCleanup();
      } finally {
        this._runScope?.dispose();
      }
    } finally {
      this._runScope = null;
      cleanupSources(this);
      cleanupPropertySources(this);
      clearSubscribers(this);
      // Manual dispose: drop the owner's reference so a long-lived
      // scope doesn't accumulate dead effects.
      const owner = this._owner;
      if (owner && !owner.disposed) owner._detach(this);
    }
  }
}

EffectNode.prototype._run = function run(this: EffectNode): void {
  const runStart = __DEV__ ? performance.now() : 0;
  // Before re-running, force-revalidate computed sources and check
  // if any source actually changed value. This prevents re-running
  // effects when a computed recomputes to the same value.
  // Skip this optimization when the effect has reactive proxy property
  // deps, since those aren't tracked in _sources/_sourceVersions.
  if (!this._hasPropertyDeps) {
    const singleSource = this._singleSource;
    const versions = this._sourceVersions;
    if (singleSource) {
      singleSource._revalidate?.();
      if (singleSource._version === this._singleSourceVersion) return;
    } else if (versions && versions.size > 0) {
      // Force computeds to recompute
      for (const source of this._sources) {
        if (source._revalidate) {
          source._revalidate();
        }
      }
      // Check if any version actually changed
      let changed = false;
      for (const [source, version] of versions) {
        if (source._version !== version) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
    }
  }

  // Run cleanup from previous execution, then tear down what that run
  // created (nested effects, child scopes, onCleanup callbacks).
  try {
    this._runCleanup();
  } finally {
    this._runScope?.reset();
  }

  // Mark dependencies read during this run, then sweep only stale links.
  // Stable DOM bindings keep their indexed edges instead of unlinking
  // and re-linking on every flush.
  const trackEpoch = beginDependencyTracking();
  cleanupPropertySources(this);
  this._hasPropertyDeps = false;

  // Execute and track new dependencies inside the run scope.
  pushSubscriber(this, trackEpoch);
  const prevScope = enterRunScope(this);
  const leakFrame = __DEV__
    ? beginLeakFrame(this._isRender ? 'renderEffect' : 'effect', this._label)
    : null;
  try {
    this._cleanup = this._fn();
  } finally {
    restoreScopeState(prevScope);
    popSubscriber();
    cleanupStaleSources(this, trackEpoch);
    if (__DEV__) {
      endLeakFrame(leakFrame, this, typeof this._cleanup === 'function');
    }
  }

  // Snapshot source versions for next dirty check.
  const sources = this._sources;
  if (sources.length === 1) {
    const source = sources[0]!;
    this._singleSource = source;
    this._singleSourceVersion = source._version;
  } else {
    this._singleSource = undefined;
    this._singleSourceVersion = undefined;
  }
  if (sources.length > 1) {
    const map = this._sourceVersions ?? (this._sourceVersions = new Map());
    if (map.size > 0) map.clear();
    for (const source of sources) {
      map.set(source, source._version);
    }
  } else if (this._sourceVersions && this._sourceVersions.size > 0) {
    this._sourceVersions.clear();
  }

  if (__DEV__) {
    recordEffectRun(this, performance.now() - runStart);
  }
};

function createEffectNode(
  fn: () => void | (() => void),
  isRender: boolean,
  label?: string
): () => void {
  const owner = getCurrentScope();
  const node = new EffectNode(fn, isRender, owner, label);

  if (__DEV__) {
    registerNode(node, isRender ? 'renderEffect' : 'effect', label);
  }

  // Run immediately on creation. A throwing first run surfaces to the
  // caller (component setup, where an error boundary can catch it), so the
  // node is never handed out: dispose it rather than leave it subscribed
  // to whatever it read before the throw.
  try {
    node._run!();
  } catch (err) {
    node._dispose();
    throw err;
  }

  // Auto-dispose renderEffects whose first run tracked no reactive sources
  // AND returned no cleanup function. Compiled output wraps every dynamic
  // JSX bit (`{row.id}`, `{user.name}`) in a renderEffect — many are static
  // in practice. A ReactiveNode that never re-fires is pure overhead;
  // reclaim it immediately. The cleanup guard preserves semantics for the
  // rare case where an effect registers teardown without tracking a source.
  // A static effect never re-runs, so what its one run created is handed
  // straight to the owner.
  if (
    isRender &&
    node._sources.length === 0 &&
    !node._hasPropertyDeps &&
    !node._cleanup
  ) {
    if (__DEV__) unregisterNode(node);
    const runScope = node._runScope as Scope | null;
    if (runScope) {
      node._runScope = null;
      if (owner && !owner.disposed) owner.addChild(runScope);
    }
    return NO_OP_DISPOSE;
  }

  // Register with the owner scope for automatic disposal.
  owner?.addChild(node);

  // Return dispose function
  return () => node._dispose();
}

const NO_OP_DISPOSE = (): void => {};

/**
 * Create a reactive effect. Re-runs whenever any signal/reactive
 * value read inside `fn` changes.
 *
 * The optional return value of `fn` is a cleanup function that runs
 * before each re-execution and when the effect is disposed.
 *
 * @returns A dispose function to manually stop the effect.
 */
export function effect(fn: () => void | (() => void), label?: string): () => void {
  return createEffectNode(fn, false, label);
}

/**
 * Like effect(), but scheduled at render priority: within a flush, render
 * effects run before user effects, so effect() callbacks observe the DOM
 * already updated. Flushes happen at microtask timing — this is an ordering
 * guarantee within the flush, not a "before browser paint" guarantee.
 * Used internally by the compiler for DOM-updating effects.
 */
export function renderEffect(fn: () => void | (() => void), label?: string): () => void {
  return createEffectNode(fn, true, label);
}
