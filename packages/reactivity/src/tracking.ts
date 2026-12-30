/**
 * Core dependency tracking system.
 *
 * Uses a subscriber stack to track which reactive nodes are read during
 * which computations. This is the shared foundation for both signals and
 * reactive proxies.
 */

export interface ReactiveNode {
  /**
   * Sources this node depends on. Omitted on source-only nodes (signals,
   * selector buckets), which never subscribe to anything.
   */
  _sources?: ReactiveNode[];
  /** Parallel slot indexes into each source's `_subscribers` array. */
  _sourceSlots?: number[];
  /** Parallel tracking epochs for mark/sweep dependency cleanup. */
  _sourceMarks?: number[];
  /** Lazy source -> slot index lookup for wide fan-in nodes (>= 16 sources). */
  _sourceIndexMap?: Map<ReactiveNode, number>;
  /** Last dependency-tracking epoch that observed this source (O(1) repeat-read guard). */
  _lastTrackEpoch?: number;
  /** Nodes that depend on this */
  _subscribers: ReactiveNode[];
  /** Parallel slot indexes into each subscriber's `_sources` array. */
  _subscriberSlots?: number[];
  /** Incremented on each value change */
  _version: number;
  /** Whether this node needs re-evaluation */
  _dirty: boolean;
  /** Run by the scheduler (effects, selector watchers). Absent on computeds and disposed effects. */
  _run?(): void;
  /** Mark this node as dirty and propagate */
  _markDirty?(): void;
  /** Force recomputation if dirty (computeds only). Returns true if value changed. */
  _revalidate?(): boolean;
  /**
   * Scheduling priority. Render effects ('render') flush before user
   * effects ('user') in the same tick. Plain signals/computeds don't
   * carry a priority - it only matters at the leaf (the effect) where
   * scheduleDirty is called.
   */
  _priority?: 'render' | 'user';
  /** Called when `_subscribers` transitions from 0 to 1 (lazy activation). */
  _onSubscribed?(): void;
  /** Called when `_subscribers` transitions from 1 to 0 (lazy deactivation). */
  _onUnsubscribed?(): void;
  /** Forward-only source list retained by inactive computeds for version checks. */
  _observedSources?: ReactiveNode[];
  /** True while an unsubscribed computed evaluates and only needs forward refs. */
  _observeOnly?: boolean;
  /** Record a forward-only dependency during `_observeOnly` evaluation. */
  _recordObserved?(source: ReactiveNode): void;
  /** Clean up this node */
  _dispose(): void;
}

/**
 * Monotonic write clock incremented whenever any reactive source mutates
 * (signal, reactive proxy property, selector bucket). Exposed as a single
 * shared counter object so hot signal writes do one SMI increment with no
 * cross-module function call overhead.
 */
export const reactiveClock = { version: 0 };

// ---------------------------------------------------------------------------
// Synchronous notification queue (for glitch-free `subscribe(computed, fn)`)
// ---------------------------------------------------------------------------

let notifyDepth = 0;
let drainingSyncListeners = false;
const syncListeners: Array<() => void> = [];

export function beginNotify(): void {
  notifyDepth++;
}

export function enqueueSyncListener(fn: () => void): void {
  if (notifyDepth > 0 || drainingSyncListeners) {
    syncListeners.push(fn);
  } else {
    fn();
  }
}

export function endNotify(): void {
  notifyDepth--;
  if (notifyDepth === 0 && !drainingSyncListeners && syncListeners.length > 0) {
    // Drain in FIFO order; listeners that trigger further writes append to
    // the queue and are drained in the same turn.
    drainingSyncListeners = true;
    let i = 0;
    try {
      while (i < syncListeners.length) {
        syncListeners[i++]!();
      }
    } finally {
      syncListeners.length = 0;
      drainingSyncListeners = false;
    }
  }
}

let currentSubscriber: ReactiveNode | null = null;
let currentTrackEpoch = 0;
let nextTrackEpoch = 1;
// Saved (subscriber, epoch) pairs as parallel arrays: every effect run and
// computed evaluation pushes one, and an object per push was measurable
// allocation on hot paths.
const subscriberStack: Array<ReactiveNode | null> = [];
const epochStack: number[] = [];

/**
 * Whether we're currently inside a computed evaluation.
 * Used in dev mode to warn about signal writes inside computed.
 */
let _insideComputed = false;

export function isInsideComputed(): boolean {
  return _insideComputed;
}

/** Returns the previous value, for the caller to restore. */
export function setInsideComputed(value: boolean): boolean {
  const previous = _insideComputed;
  _insideComputed = value;
  return previous;
}

export function getCurrentSubscriber(): ReactiveNode | null {
  return currentSubscriber;
}

export function pushSubscriber(sub: ReactiveNode | null, trackEpoch = 0): void {
  subscriberStack.push(currentSubscriber);
  epochStack.push(currentTrackEpoch);
  currentSubscriber = sub;
  currentTrackEpoch = trackEpoch;
}

export function popSubscriber(): void {
  if (subscriberStack.length === 0) {
    currentSubscriber = null;
    currentTrackEpoch = 0;
    return;
  }
  currentSubscriber = subscriberStack.pop()!;
  currentTrackEpoch = epochStack.pop()!;
}

/**
 * Subscribe the current subscriber to a source node.
 * Called when a reactive value is read.
 */
export function track(source: ReactiveNode): void {
  if (currentSubscriber) {
    subscribe(source, currentSubscriber);
  }
}

/**
 * Shared empty edge lists for nodes with no links yet. Safe to share
 * because `subscribe` replaces an empty list instead of pushing into it,
 * and removal only touches non-empty lists.
 */
export const NO_NODES: ReactiveNode[] = [];
export const NO_NUMBERS: number[] = [];

const SOURCE_INDEX_MAP_THRESHOLD = 16;

export function subscribe(source: ReactiveNode, subscriber: ReactiveNode): void {
  const isActiveRead = subscriber === currentSubscriber && currentTrackEpoch > 0;
  if (isActiveRead && source._lastTrackEpoch === currentTrackEpoch) {
    return;
  }

  if (subscriber._observeOnly) {
    if (isActiveRead) source._lastTrackEpoch = currentTrackEpoch;
    subscriber._recordObserved!(source);
    return;
  }

  const sources = subscriber._sources;
  const subscriberIndex = sources ? sources.length : 0;
  if (subscriberIndex > 0) {
    const sourceMarks = subscriber._sourceMarks!;
    const indexMap = subscriber._sourceIndexMap;
    if (indexMap) {
      const existingIndex = indexMap.get(source);
      if (existingIndex !== undefined) {
        sourceMarks[existingIndex] = currentTrackEpoch;
        if (isActiveRead) source._lastTrackEpoch = currentTrackEpoch;
        return;
      }
    } else {
      for (let i = 0; i < subscriberIndex; i++) {
        if (sources![i] === source) {
          sourceMarks[i] = currentTrackEpoch;
          if (isActiveRead) source._lastTrackEpoch = currentTrackEpoch;
          return;
        }
      }
    }
  }

  // The first edge on either side allocates exact-size arrays. Most
  // bindings read one source and most signals feed one binding, and an
  // array grown from [] by push reserves ~17 slots, in each of five
  // parallel arrays per edge. Edges are only ever added here, so an empty
  // list is replaced rather than pushed into.
  const sourceIndex = source._subscribers.length;
  if (sourceIndex === 0) {
    source._subscribers = [subscriber];
    source._subscriberSlots = [subscriberIndex];
  } else {
    source._subscribers.push(subscriber);
    source._subscriberSlots!.push(subscriberIndex);
  }
  if (subscriberIndex === 0) {
    subscriber._sources = [source];
    subscriber._sourceSlots = [sourceIndex];
    subscriber._sourceMarks = [currentTrackEpoch];
  } else {
    sources!.push(source);
    subscriber._sourceSlots!.push(sourceIndex);
    subscriber._sourceMarks!.push(currentTrackEpoch);
    let indexMap = subscriber._sourceIndexMap;
    if (indexMap) {
      indexMap.set(source, subscriberIndex);
    } else if (subscriberIndex >= SOURCE_INDEX_MAP_THRESHOLD) {
      indexMap = new Map<ReactiveNode, number>();
      for (let i = 0; i <= subscriberIndex; i++) {
        indexMap.set(sources![i]!, i);
      }
      subscriber._sourceIndexMap = indexMap;
    }
  }
  if (isActiveRead) source._lastTrackEpoch = currentTrackEpoch;

  if (sourceIndex === 0 && source._onSubscribed) {
    source._onSubscribed();
  }
}

export function beginDependencyTracking(): number {
  return nextTrackEpoch++;
}

export function cleanupStaleSources(node: ReactiveNode, trackEpoch: number): void {
  const sources = node._sources;
  const sourceMarks = node._sourceMarks;
  if (!sources || !sourceMarks) return;
  for (let i = sources.length - 1; i >= 0; i--) {
    if (sourceMarks[i] !== trackEpoch) removeSourceAt(node, i);
  }
}

/**
 * Remove all source->subscriber links for a node. Called on disposal;
 * re-runs sweep only the stale links with `cleanupStaleSources`.
 */
export function cleanupSources(node: ReactiveNode): void {
  const sources = node._sources;
  if (!sources) return;
  for (let i = sources.length - 1; i >= 0; i--) {
    removeSourceAt(node, i);
  }
}

export function clearSubscribers(node: ReactiveNode): void {
  const subscribers = node._subscribers;
  const subscriberSlots = node._subscriberSlots;
  if (subscriberSlots) {
    for (let i = 0; i < subscribers.length; i++) {
      const subscriber = subscribers[i]!;
      const sources = subscriber._sources;
      const sourceSlots = subscriber._sourceSlots;
      if (!sources || !sourceSlots) continue;
      const lastIndex = sources.length - 1;
      const index = subscriberSlots[i]!;
      if (index >= 0 && index <= lastIndex) {
        const indexMap = subscriber._sourceIndexMap;
        indexMap?.delete(node);
        if (index !== lastIndex) {
          const movedSource = sources[lastIndex]!;
          const movedSourceSlot = sourceSlots[lastIndex]!;
          const movedMark = subscriber._sourceMarks?.[lastIndex];
          sources[index] = movedSource;
          sourceSlots[index] = movedSourceSlot;
          if (subscriber._sourceMarks && movedMark !== undefined) {
            subscriber._sourceMarks[index] = movedMark;
          }
          movedSource._subscriberSlots![movedSourceSlot] = index;
          indexMap?.set(movedSource, index);
        }
        sources.pop();
        sourceSlots.pop();
        subscriber._sourceMarks?.pop();
      }
    }
    subscriberSlots.length = 0;
  }
  subscribers.length = 0;
}

function removeSourceAt(node: ReactiveNode, sourceListIndex: number): void {
  const sources = node._sources!;
  const sourceSlots = node._sourceSlots!;
  const sourceMarks = node._sourceMarks;
  const source = sources[sourceListIndex]!;
  const subscriberSlots = source._subscriberSlots;
  const sourceSubscriberIndex = sourceSlots[sourceListIndex]!;
  const lastSubscriberIndex = source._subscribers.length - 1;

  if (sourceSubscriberIndex >= 0 && sourceSubscriberIndex <= lastSubscriberIndex) {
    if (sourceSubscriberIndex !== lastSubscriberIndex) {
      const movedSubscriber = source._subscribers[lastSubscriberIndex]!;
      const movedSubscriberSlot = subscriberSlots?.[lastSubscriberIndex];
      source._subscribers[sourceSubscriberIndex] = movedSubscriber;
      if (subscriberSlots && movedSubscriberSlot !== undefined) {
        subscriberSlots[sourceSubscriberIndex] = movedSubscriberSlot;
        movedSubscriber._sourceSlots![movedSubscriberSlot] = sourceSubscriberIndex;
      }
    }
    source._subscribers.pop();
    subscriberSlots?.pop();
  }

  const lastSourceListIndex = sources.length - 1;
  const indexMap = node._sourceIndexMap;
  indexMap?.delete(source);
  if (sourceListIndex !== lastSourceListIndex) {
    const movedSource = sources[lastSourceListIndex]!;
    const movedSourceSlot = sourceSlots[lastSourceListIndex]!;
    const movedMark = sourceMarks?.[lastSourceListIndex];
    sources[sourceListIndex] = movedSource;
    sourceSlots[sourceListIndex] = movedSourceSlot;
    if (sourceMarks && movedMark !== undefined) {
      sourceMarks[sourceListIndex] = movedMark;
    }
    movedSource._subscriberSlots![movedSourceSlot] = sourceListIndex;
    indexMap?.set(movedSource, sourceListIndex);
  }
  sources.pop();
  sourceSlots.pop();
  sourceMarks?.pop();

  if (source._subscribers.length === 0 && source._onUnsubscribed) {
    source._onUnsubscribed();
  }
}

/**
 * Versioned source node representing one property on a `reactive()` target.
 * Participating in the standard `_sources`/`_subscribers` graph means proxy
 * reads get full version-based memoization, O(1) repeat-read deduplication,
 * and automatic cleanup without WeakMap churn on every effect re-run.
 */
class PropertyNode implements ReactiveNode {
  _subscribers: ReactiveNode[] = NO_NODES;
  _version = 0;
  _dirty = false;

  constructor(
    private readonly _target: object,
    private readonly _key: PropertyKey,
    private readonly _depsMap: Map<PropertyKey, PropertyNode>,
  ) {}

  _onUnsubscribed(): void {
    // Bump version before eviction so any unobserved computed holding a
    // forward reference to this node recomputes and picks up a fresh node.
    this._version++;
    if (this._depsMap.get(this._key) === this) {
      this._depsMap.delete(this._key);
      if (this._depsMap.size === 0) targetMap.delete(this._target);
    }
  }

  _dispose(): void {
    clearSubscribers(this);
  }
}

/**
 * Property-level tracking for reactive proxies.
 * Maps target object -> property key -> versioned PropertyNode.
 */
const targetMap = new WeakMap<object, Map<PropertyKey, PropertyNode>>();

export function trackProperty(target: object, key: PropertyKey): void {
  if (!currentSubscriber) return;
  let depsMap = targetMap.get(target);
  if (!depsMap) {
    depsMap = new Map();
    targetMap.set(target, depsMap);
  }
  let propNode = depsMap.get(key);
  if (!propNode) {
    propNode = new PropertyNode(target, key, depsMap);
    depsMap.set(key, propNode);
  }
  subscribe(propNode, currentSubscriber);
}

export function getPropertyNode(
  target: object,
  key: PropertyKey,
): ReactiveNode | undefined {
  return targetMap.get(target)?.get(key);
}

export function getPropertyMap(
  target: object,
): Map<PropertyKey, ReactiveNode> | undefined {
  return targetMap.get(target);
}

/** Introspection helper for tests verifying reactive proxy cleanup. */
export function getPropertySubscribers(
  target: object,
  key: PropertyKey,
): Set<ReactiveNode> | undefined {
  const node = targetMap.get(target)?.get(key);
  return node && node._subscribers.length > 0 ? new Set(node._subscribers) : undefined;
}
