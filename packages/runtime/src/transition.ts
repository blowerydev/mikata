/**
 * Transition primitives for animated enter/exit of DOM nodes.
 *
 * transition()      - like show() but with enter/exit animations
 * transitionGroup() - like each() but with per-item enter/exit animations
 *
 * Supports both CSS class-based transitions (like Vue's <Transition>)
 * and JavaScript animation hooks (for GSAP, Web Animations API, etc).
 *
 * CSS class convention (same as Vue):
 *   {name}-enter-from   → applied at insert, removed after a forced reflow
 *   {name}-enter-active → applied during entire enter phase
 *   {name}-enter-to     → applied after that reflow, removed when enter ends
 *   {name}-leave-from   → applied at removal start, removed after a forced reflow
 *   {name}-leave-active → applied during entire leave phase
 *   {name}-leave-to     → applied after that reflow, removed when leave ends
 */

import {
  renderEffect,
  signal,
  createScope,
  getCurrentScope,
  runWithOwner,
  suppressLeakTracking,
  type Scope,
} from '@mikata/reactivity';
import { hydration, isHydrating } from './hydration';
import { growOnServer, renderBranch } from './control-flow';
import { isSSR } from './env';
import {
  _heldRoot,
  _holdNode,
  currentNode,
  _swapNode,
  firstNodeOf,
  followNode,
  parentOfMarker,
  placeNode,
  removeNode,
  setContent,
  setHeldNode,
  type NodeHolder,
} from './replaced-nodes';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TransitionOptions {
  /**
   * CSS transition name. Generates class names:
   * `{name}-enter-from`, `{name}-enter-active`, `{name}-enter-to`,
   * `{name}-leave-from`, `{name}-leave-active`, `{name}-leave-to`
   */
  name?: string;

  /** Override individual enter classes */
  enterFrom?: string;
  enterActive?: string;
  enterTo?: string;

  /** Override individual leave classes */
  leaveFrom?: string;
  leaveActive?: string;
  leaveTo?: string;

  /**
   * Longest time in ms to wait for transitionend/animationend before
   * finishing the phase; keep it at least as long as the CSS transition.
   * Ignored for a phase with an onEnter/onLeave hook. Default: 300
   */
  duration?: number;

  /**
   * Whether to animate the initial render. Default: false
   */
  appear?: boolean;

  /**
   * Transition mode:
   * - 'out-in': old element leaves first, then new enters
   * - 'in-out': new element enters first, then old leaves
   * - undefined: both happen simultaneously (default)
   */
  mode?: 'out-in' | 'in-out';

  // --- JS hooks (called in addition to CSS classes) ---

  /** Called before enter starts. */
  onBeforeEnter?: (el: Element) => void;
  /** Called when enter starts. Call `done()` to signal completion. */
  onEnter?: (el: Element, done: () => void) => void;
  /** Called after enter completes. */
  onAfterEnter?: (el: Element) => void;

  /** Called before leave starts. el is still in the DOM. */
  onBeforeLeave?: (el: Element) => void;
  /** Called when leave starts. Call `done()` to signal completion. */
  onLeave?: (el: Element, done: () => void) => void;
  /** Called after leave completes, just before el is removed from the DOM. */
  onAfterLeave?: (el: Element) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Whether this options object has any animation configuration.
 */
function hasAnimation(opts: TransitionOptions): boolean {
  return !!(
    opts.name ||
    opts.enterFrom || opts.enterActive || opts.enterTo ||
    opts.leaveFrom || opts.leaveActive || opts.leaveTo ||
    opts.onEnter || opts.onLeave ||
    opts.onBeforeEnter || opts.onAfterEnter ||
    opts.onBeforeLeave || opts.onAfterLeave
  );
}

function resolveClasses(opts: TransitionOptions) {
  const name = opts.name ?? 'v';
  return {
    enterFrom: opts.enterFrom ?? `${name}-enter-from`,
    enterActive: opts.enterActive ?? `${name}-enter-active`,
    enterTo: opts.enterTo ?? `${name}-enter-to`,
    leaveFrom: opts.leaveFrom ?? `${name}-leave-from`,
    leaveActive: opts.leaveActive ?? `${name}-leave-active`,
    leaveTo: opts.leaveTo ?? `${name}-leave-to`,
  };
}

/**
 * Wait for a CSS transition or animation to end on an element.
 * Falls back to a timeout if no event fires.
 */
function whenTransitionEnds(
  el: Element,
  fallbackMs: number
): Promise<void> {
  return new Promise<void>((resolve) => {
    let resolved = false;
    const done = () => {
      if (resolved) return;
      resolved = true;
      el.removeEventListener('transitionend', onEnd);
      el.removeEventListener('animationend', onEnd);
      resolve();
    };
    const onEnd = (e: Event) => {
      if (e.target === el) done();
    };
    // `done()` always runs (either from one of the events or from the
    // fallback timer) and removes both listeners, so the subscriptions
    // are guaranteed to be torn down even though the leak detector
    // can't see the link to a containing effect.
    suppressLeakTracking(() => {
      el.addEventListener('transitionend', onEnd);
      el.addEventListener('animationend', onEnd);
      setTimeout(done, fallbackMs);
    });
  });
}

/**
 * Force a browser reflow so that adding a class in the same frame
 * as removing another actually triggers a CSS transition.
 */
function forceReflow(el: Element): void {
  (el as HTMLElement).offsetHeight;
}

/**
 * Run the enter transition on an element.
 */
async function runEnter(
  el: Element,
  opts: TransitionOptions
): Promise<void> {
  const cls = resolveClasses(opts);
  const duration = opts.duration ?? 300;

  opts.onBeforeEnter?.(el);

  // 1. Apply enter-from + enter-active
  el.classList.add(cls.enterFrom, cls.enterActive);
  forceReflow(el);

  // 2. Swap enter-from → enter-to
  el.classList.remove(cls.enterFrom);
  el.classList.add(cls.enterTo);

  // 3. Wait for transition to finish
  if (opts.onEnter) {
    await new Promise<void>((resolve) => opts.onEnter!(el, resolve));
  } else {
    await whenTransitionEnds(el, duration);
  }

  // 4. Clean up classes
  el.classList.remove(cls.enterActive, cls.enterTo);

  opts.onAfterEnter?.(el);
}

/**
 * Run the leave transition on an element.
 */
async function runLeave(
  el: Element,
  opts: TransitionOptions
): Promise<void> {
  const cls = resolveClasses(opts);
  const duration = opts.duration ?? 300;

  opts.onBeforeLeave?.(el);

  // 1. Apply leave-from + leave-active
  el.classList.add(cls.leaveFrom, cls.leaveActive);
  forceReflow(el);

  // 2. Swap leave-from → leave-to
  el.classList.remove(cls.leaveFrom);
  el.classList.add(cls.leaveTo);

  // 3. Wait
  if (opts.onLeave) {
    await new Promise<void>((resolve) => opts.onLeave!(el, resolve));
  } else {
    await whenTransitionEnds(el, duration);
  }

  // 4. Clean up classes
  el.classList.remove(cls.leaveActive, cls.leaveTo);

  opts.onAfterLeave?.(el);
}

// ---------------------------------------------------------------------------
// transition() - animated show()
// ---------------------------------------------------------------------------

/**
 * Conditional rendering with enter/exit transitions.
 * Same signature as show() but with a transition options argument.
 *
 * A change to `when` during a running animation takes effect once that
 * animation ends.
 *
 * Usage:
 *   transition(
 *     () => visible(),
 *     () => <Modal>Content</Modal>,
 *     () => <Placeholder />,
 *     { name: 'fade', duration: 300 }
 *   )
 *
 *   // Without fallback:
 *   transition(
 *     () => visible(),
 *     () => <Modal />,
 *     { name: 'fade' }
 *   )
 */
export function transition<T>(
  when: () => T | null | undefined | false | 0 | '',
  render: (value: NonNullable<T>) => Node,
  fallbackOrOpts?: (() => Node) | TransitionOptions,
  opts?: TransitionOptions
): Node {
  // Overload: transition(when, render, opts) or transition(when, render, fallback, opts)
  let fallback: (() => Node) | undefined;
  let options: TransitionOptions;

  if (typeof fallbackOrOpts === 'function') {
    fallback = fallbackOrOpts;
    options = opts ?? {};
  } else {
    fallback = undefined;
    options = fallbackOrOpts ?? {};
  }

  const animated = hasAnimation(options);

  let currentScope: Scope | null = null;
  let currentBranch: 'render' | 'fallback' | 'none' = 'none';
  let isFirstRender = true;
  let transitioning = false;
  // Bumped after an animation that a change arrived during, to catch up.
  let missedChange = false;
  const [settled, setSettled] = signal(0);
  const finish = () => {
    transitioning = false;
    if (!missedChange) return;
    missedChange = false;
    setSettled((n) => n + 1);
  };
  // Branches outlive the effect run that mounts them, so they belong to
  // the owner rather than the effect's per-run scope.
  const owner = getCurrentScope();
  const current = _holdNode(document.createComment('transition'), owner);

  renderEffect(() => runWithOwner(owner, () => {
    settled();
    const value = when();
    const newBranch: 'render' | 'fallback' | 'none' = value
      ? 'render'
      : fallback
        ? 'fallback'
        : 'none';

    if (transitioning) {
      missedChange = true;
      return;
    }
    if (newBranch === currentBranch) {
      // Off from the start: hydration has to put the comment in its place.
      if (isHydrating() && !current.node.parentNode) {
        hydration!.placeEmptyBranch(current.node as Comment);
      }
      return;
    }

    const oldScope = currentScope;
    const isInitial = isFirstRender;
    isFirstRender = false;

    // Create the new node
    let newNode: Node;
    let newScope: Scope | null = null;

    if (value) {
      const scope = createScope(() => {
        newNode = renderBranch(() => render(value as NonNullable<T>));
      });
      newScope = scope;
    } else if (fallback) {
      const scope = createScope(() => {
        newNode = renderBranch(fallback!);
      });
      newScope = scope;
    } else {
      newNode = document.createComment('transition:empty');
    }

    newNode = currentNode(newNode!, current);
    const parent = current.node.parentNode;

    // --- Not in DOM yet (initial setup before appendChild) ---
    if (!parent) {
      setHeldNode(current, newNode!);
      currentScope = newScope;
      currentBranch = newBranch;
      if (oldScope) oldScope.dispose();

      // Schedule appear animation after the node is in the DOM
      if (animated && isInitial && options.appear && newNode! instanceof Element) {
        queueMicrotask(() => {
          if (newNode!.isConnected) {
            runEnter(newNode! as Element, options);
          }
        });
      }
      return;
    }

    // --- No animation configured: swap synchronously (like show()) ---
    if (!animated) {
      _swapNode(current, newNode!);
      currentScope = newScope;
      currentBranch = newBranch;
      if (oldScope) oldScope.dispose();
      return;
    }

    // --- Animated swap ---
    currentScope = newScope;
    currentBranch = newBranch;
    transitioning = true;

    if (options.mode === 'out-in') {
      doOutIn(parent, current, newNode!, oldScope, options).then(finish);
    } else if (options.mode === 'in-out') {
      doInOut(parent, current, newNode!, oldScope, options).then(finish);
    } else {
      doSimultaneous(parent, current, newNode!, oldScope, options).then(finish);
    }
  }));

  return _heldRoot(current);
}

// Either node may swap its root while an animation runs, so both stay held.

async function doOutIn(
  parent: Node, current: NodeHolder, newNode: Node,
  oldScope: Scope | null, opts: TransitionOptions
): Promise<void> {
  const next = _holdNode(newNode, current.scope);
  const after = current.node.nextSibling;
  if (current.node instanceof Element) await runLeave(current.node, opts);
  // Something around the transition may have removed it in the meantime.
  if (current.scope?.disposed) return;
  // So may a hook, and then the new node goes where it was.
  if (!current.node.parentNode) placeNode(parent, next.node, after?.parentNode === parent ? after : null);
  _swapNode(current, next.node);
  next.ended = true;
  if (oldScope) oldScope.dispose();
  if (next.node instanceof Element) await runEnter(next.node, opts);
}

/** Insert `newNode` before the current one. Returns a holder for that one, which still has to leave. */
function insertNext(parent: Node, current: NodeHolder, newNode: Node): NodeHolder {
  const oldNode = current.node;
  setHeldNode(current, placeNode(parent, newNode, firstNodeOf(oldNode)));
  return _holdNode(oldNode, current.scope);
}

async function doInOut(
  parent: Node, current: NodeHolder, newNode: Node,
  oldScope: Scope | null, opts: TransitionOptions
): Promise<void> {
  const old = insertNext(parent, current, newNode);
  if (current.node instanceof Element) await runEnter(current.node, opts);
  if (old.node instanceof Element) await runLeave(old.node, opts);
  removeNode(old.node);
  old.ended = true;
  if (oldScope) oldScope.dispose();
}

async function doSimultaneous(
  parent: Node, current: NodeHolder, newNode: Node,
  oldScope: Scope | null, opts: TransitionOptions
): Promise<void> {
  const old = insertNext(parent, current, newNode);
  const enterP = current.node instanceof Element ? runEnter(current.node, opts) : Promise.resolve();
  const leaveP = old.node instanceof Element ? runLeave(old.node, opts) : Promise.resolve();
  await leaveP;
  removeNode(old.node);
  old.ended = true;
  if (oldScope) oldScope.dispose();
  await enterP;
}

// ---------------------------------------------------------------------------
// transitionGroup() - animated each()
// ---------------------------------------------------------------------------

export interface TransitionGroupOptions<T> extends TransitionOptions {
  /** Stable identity key for reconciliation (defaults to item reference). */
  key?: (item: T) => unknown;
}

/**
 * List rendering with per-item enter/exit transitions.
 *
 * Accepts a unified options object `{ key, name, duration, ... }` as the 3rd
 * argument (without fallback) or 4th argument (with fallback). Also accepts
 * the legacy 5-argument form `(list, render, fallback, listOptions, transitionOpts)`.
 * `index()` is a reactive getter that updates on inserts, removals, and reorders.
 *
 * Usage:
 *   transitionGroup(
 *     () => items(),
 *     (item, index) => <Card item={item} index={index()} />,
 *     { key: (item) => item.id, name: 'list', duration: 300 }
 *   )
 */
export function transitionGroup<T>(
  list: () => readonly T[],
  render: (item: T, index: () => number) => Node,
  options?: TransitionGroupOptions<T>,
): Node;
export function transitionGroup<T>(
  list: () => readonly T[],
  render: (item: T, index: () => number) => Node,
  fallback?: () => Node,
  options?: TransitionGroupOptions<T>,
): Node;
export function transitionGroup<T>(
  list: () => readonly T[],
  render: (item: T, index: () => number) => Node,
  fallback?: () => Node,
  listOptions?: { key?: (item: T) => unknown },
  transitionOpts?: TransitionOptions,
): Node;
export function transitionGroup<T>(
  list: () => readonly T[],
  render: (item: T, index: () => number) => Node,
  fallbackOrOptions?: (() => Node) | TransitionGroupOptions<T>,
  listOrUnifiedOpts?: TransitionGroupOptions<T> | { key?: (item: T) => unknown },
  transitionOpts?: TransitionOptions,
): Node {
  let fallback: (() => Node) | undefined;
  let mergedOpts: TransitionGroupOptions<T>;
  if (typeof fallbackOrOptions === 'function') {
    fallback = fallbackOrOptions;
    mergedOpts = { ...(listOrUnifiedOpts as TransitionGroupOptions<T>), ...transitionOpts };
  } else {
    fallback = undefined;
    mergedOpts = { ...fallbackOrOptions, ...transitionOpts };
  }
  const opts: TransitionOptions = mergedOpts;
  const animated = hasAnimation(opts);
  // As in each(): while hydrating, rows are adopted where they are in the page
  // and only the marker is returned.
  const hydrating = isHydrating();
  const marker = document.createComment('transition-group');
  let container: Node = marker;
  if (!hydrating) {
    container = document.createDocumentFragment();
    container.appendChild(marker);
  }

  type ItemEntry = NodeHolder & {
    scope: Scope;
    item: T;
    setIndex: ((index: number) => void) | null;
  };

  let entries: ItemEntry[] = [];
  let fallbackEntry: (NodeHolder & { scope: Scope }) | null = null;
  /** Rows and fallbacks that are still in the page for their leave animation. */
  const leaving = new Set<NodeHolder>();
  /** Everything in front of the marker, in order: what is shown and what is leaving. */
  let placed: NodeHolder[] = [];
  let isFirstRender = true;
  const keyFn = mergedOpts.key ?? ((item: T) => item);
  const usesIndex = render.length !== 1;
  // Entries are reused across runs, so they belong to the owner.
  const owner = getCurrentScope();
  const onServer = isSSR() ? _holdNode(marker, owner) : null;
  setContent(marker, () => placed.map((entry) => entry.node));

  const leave = (entry: NodeHolder & { scope: Scope }, animate: boolean): void => {
    if (animate && entry.node instanceof Element) {
      leaving.add(entry);
      runLeave(entry.node, opts).then(() => {
        leaving.delete(entry);
        placed = placed.filter((other) => other !== entry);
        removeNode(entry.node);
        entry.scope.dispose();
      });
    } else {
      removeNode(entry.node);
      entry.scope.dispose();
    }
  };

  /** Update `placed`. Leaving nodes stay where they are, between those in `shown`. */
  const notePlaced = (shown: NodeHolder[]): void => {
    if (leaving.size === 0) {
      placed = shown;
      return;
    }
    const byNode = new Map([...leaving, ...shown].map((entry) => [entry.node, entry]));
    placed = [];
    for (let node = marker.previousSibling; node && byNode.size > 0; node = node.previousSibling) {
      const entry = byNode.get(node);
      if (entry) placed.push(entry);
      byNode.delete(node);
    }
    placed.reverse();
  };

  const enter = (added: (NodeHolder & { scope: Scope })[], adopted: boolean): void => {
    const run = () => {
      for (const { node, scope } of added) {
        if (!scope.disposed && node instanceof Element) runEnter(node, opts);
      }
    };
    // Hooks may build nodes, which must not claim the server's.
    if (adopted) queueMicrotask(run);
    else run();
  };

  /** The rows or the fallback have claimed their nodes; the server's marker comes next. */
  const finishAdoption = (adopted: NodeHolder[]): void => {
    hydration!.placeListMarker(marker);
    hydration!.setAdoptedNodes(marker, [...adopted.map((entry) => entry.node), marker]);
  };

  renderEffect(() => runWithOwner(owner, () => {
    const items = list();
    // The first run while hydrating takes over what the server rendered. The
    // marker gets its place after that, where the cursor is then.
    const adopting = hydrating && isFirstRender;
    if (onServer && !fallbackEntry && entries.length === 0 && (items.length > 0 || fallback)) {
      growOnServer(onServer);
    }
    const parent = adopting ? null : parentOfMarker(marker);
    const renderRow = (build: () => Node): Node => {
      const render = () => renderBranch(build, true);
      return adopting ? hydration!.withinList(marker.data, render) : render();
    };
    // The server's HTML has the list as it is once animations have ended.
    const shouldAnimate = animated && !isSSR() && (!isFirstRender || !!opts.appear);

    // Remove fallback if it exists
    if (fallbackEntry) {
      leave(fallbackEntry, shouldAnimate);
      fallbackEntry = null;
    }

    if (items.length === 0 && fallback) {
      // Remove all items
      for (const entry of entries) leave(entry, shouldAnimate);
      entries = [];

      // Show fallback
      let fallbackNode: Node;
      const scope = createScope(() => {
        fallbackNode = renderRow(fallback!);
      });
      fallbackEntry = followNode({ node: fallbackNode!, scope, outer: null });
      if (adopting) finishAdoption([fallbackEntry]);
      else placeNode(parent!, fallbackNode!, marker);
      notePlaced([fallbackEntry]);

      if (shouldAnimate) enter([fallbackEntry], adopting);

      isFirstRender = false;
      return;
    }

    // Build a map of existing entries by key
    const oldMap = new Map<unknown, ItemEntry>();
    for (const entry of entries) {
      oldMap.set(keyFn(entry.item), entry);
    }

    // Build new entries, track which are newly created
    const newEntries: ItemEntry[] = [];
    const newKeys = new Set<unknown>();
    const brandNew: ItemEntry[] = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const key = keyFn(item);

      if (__DEV__ && newKeys.has(key)) {
        console.warn(
          `[mikata] Duplicate key "${String(key)}" in transitionGroup(). ` +
          `Duplicate keys will cause rendering issues.`
        );
      }
      newKeys.add(key);

      const existing = oldMap.get(key);
      if (existing) {
        existing.setIndex?.(i);
        newEntries.push(existing);
        oldMap.delete(key);
      } else {
        let node: Node;
        let setIndex: ((next: number) => void) | null = null;
        let indexFn: () => number;
        if (!usesIndex) {
          indexFn = () => i;
        } else {
          let indexValue = i;
          let getIndex: (() => number) | null = null;
          let setIndexImpl: ((next: number) => void) | null = null;
          indexFn = () => {
            if (!getIndex) {
              const [get, set] = signal(indexValue);
              getIndex = get;
              setIndexImpl = set;
            }
            return getIndex();
          };
          setIndex = (next: number) => {
            indexValue = next;
            setIndexImpl?.(next);
          };
        }
        const scope = createScope(() => {
          node = renderRow(() => render(item, indexFn));
        });
        const entry = followNode({ node: node!, scope, outer: null, item, setIndex });
        newEntries.push(entry);
        brandNew.push(entry);
      }
    }

    // Remove old entries
    for (const entry of oldMap.values()) leave(entry, shouldAnimate);

    // Reconcile position
    if (adopting) {
      finishAdoption(newEntries);
    } else {
      // Those that are leaving stay behind the row that they followed.
      const order: NodeHolder[] = [...newEntries];
      if (leaving.size > 0) {
        let before = -1;
        for (const entry of placed) {
          if (!leaving.has(entry)) {
            const index = order.indexOf(entry);
            if (index >= 0) before = index;
          } else if (entry.node.parentNode === parent) {
            order.splice(++before, 0, entry);
          }
        }
      }
      let nextRef: Node = marker;
      for (let i = order.length - 1; i >= 0; i--) {
        const entry = order[i]!;
        let node = entry.node;
        // Moving one that is leaving would start its animation again. It is in
        // front of `nextRef` already: only rows that are still to come are between.
        if (!leaving.has(entry) && node.nextSibling !== nextRef) {
          node = placeNode(parent!, node, nextRef);
        }
        nextRef = firstNodeOf(node);
      }
    }
    notePlaced(newEntries);

    // Enter-animate newly created nodes
    if (shouldAnimate) enter(brandNew, adopting);

    entries = newEntries;
    isFirstRender = false;
  }));

  return container;
}
