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
  _priority: 'render' | 'user';
  _cleanup: (() => void) | void = undefined;
  /**
   * Version snapshot used to skip effect re-runs when computed sources
   * revalidate to the same value. The one-source case is kept in scalar
   * fields because it is the hot path for DOM bindings and fanout effects;
   * multi-source effects lazily allocate a parallel number array aligned
   * with `_sources` (avoiding per-run Map allocation and hashing).
   */
  _singleSource: ReactiveNode | undefined = undefined;
  _singleSourceVersion: number | undefined = undefined;
  _sourceVersions: number[] = NO_NUMBERS;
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
    if (__DEV__) unregisterNode(this);
    this._run = undefined;
    this._dirty = false;
    this._singleSource = undefined;
    this._singleSourceVersion = undefined;
    if (this._sourceVersions.length > 0) this._sourceVersions.length = 0;
    try {
      try {
        this._runCleanup();
      } finally {
        this._runScope?.dispose();
      }
    } finally {
      this._runScope = null;
      cleanupSources(this);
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
  const singleSource = this._singleSource;
  if (singleSource) {
    if (singleSource._revalidate) {
      try {
        if (!singleSource._revalidate() && singleSource._version === this._singleSourceVersion) {
          return;
        }
      } catch {
        // Let `this._fn()` observe and handle/rethrow the upstream error.
      }
    } else if (singleSource._version === this._singleSourceVersion) {
      return;
    }
  } else {
    const sources = this._sources;
    const versions = this._sourceVersions;
    const len = sources.length;
    if (len > 1 && versions.length === len) {
      let changed = false;
      for (let i = 0; i < len; i++) {
        const source = sources[i]!;
        if (source._revalidate) {
          try {
            if (source._revalidate()) {
              changed = true;
              break;
            }
          } catch {
            changed = true;
            break;
          }
        }
        if (source._version !== versions[i]) {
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
  const len = sources.length;
  if (len === 1) {
    const source = sources[0]!;
    this._singleSource = source;
    this._singleSourceVersion = source._version;
    if (this._sourceVersions.length > 0) this._sourceVersions.length = 0;
  } else if (len > 1) {
    this._singleSource = undefined;
    this._singleSourceVersion = undefined;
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
  } else {
    this._singleSource = undefined;
    this._singleSourceVersion = undefined;
    if (this._sourceVersions.length > 0) this._sourceVersions.length = 0;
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

let probed = false;

/** Stands in for a subscriber, to find out whether anything reactive is read. */
const PROBE: ReactiveNode = {
  _subscribers: NO_NODES,
  _version: 0,
  _dirty: false,
  _observeOnly: true,
  _recordObserved() {
    probed = true;
  },
  _dispose() {},
};

/** Run `fn` untracked. Returns whether it read anything reactive. Also used by compiled code. */
export function _readsSignals(fn: () => void): boolean {
  const outer = probed;
  probed = false;
  pushSubscriber(PROBE);
  try {
    fn();
    return probed;
  } finally {
    popSubscriber();
    probed = outer;
  }
}

/**
 * Compiler helper for `<td>{row.label}</td>`, where `row` is the parameter of an
 * `each()` callback. Most rows are plain objects, which need no effect, but one
 * from a store does. So run `fn` once to see, and again in an effect if needed.
 */
export function _itemEffect(fn: () => void): void {
  if (_readsSignals(fn)) renderEffect(fn);
}

/** Like `_itemEffect`, for a value: returns what `read` returns, or `read` itself if that can change. */
export function _itemValue<T>(read: () => T): T | (() => T) {
  let value!: T;
  return _readsSignals(() => { value = read(); }) ? read : value;
}

/** Whether a render effect read nothing reactive on its first run, and so is gone already. */
export function _isStaticEffect(dispose: () => void): boolean {
  return dispose === NO_OP_DISPOSE;
}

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
