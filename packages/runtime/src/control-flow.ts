/**
 * Control flow primitives for conditional and list rendering.
 *
 * show(), each() and switchMatch() are functions that return DOM nodes;
 * Dynamic is a component. All manage their own reactive scopes for proper
 * cleanup.
 */

import {
  renderEffect,
  createScope,
  createLazyScope,
  getCurrentScope,
  runWithOwner,
  signal,
  untrack,
  type ReadSignal,
  type Scope,
} from '@mikata/reactivity';
import { _createComponent, disposeComponent } from './component';
import {
  isHydrating,
  adoptNext,
  pushFrame,
  popFrame,
  peekNext,
  currentFrameParent,
} from './adopt';
import { isMktSlot } from './dom';
import { _latestNode } from './replaced-nodes';

const DOCUMENT_FRAGMENT = 11;

/**
 * Resolve a branch render result to a single swappable root node.
 *
 * Control-flow helpers swap branches with a single `replaceChild`, so a
 * branch needs exactly one root. JSX fragments (and components that return
 * them) produce DocumentFragments, which empty themselves on insertion and
 * would leave the helper with no anchor for the next swap. Single-child
 * fragments unwrap; empty fragments become a placeholder comment;
 * multi-root fragments are wrapped in a layout-invisible `<mkt-slot>`
 * (display: contents) — the same wrapper `_insert` uses for multi-node
 * dynamic slots, so SSR keeps one structural node per branch.
 */
function toSingleRoot(node: Node): Node {
  if (node.nodeType !== DOCUMENT_FRAGMENT) return node;
  const count = node.childNodes.length;
  if (count === 1) return node.firstChild!;
  if (count === 0) return document.createComment('empty');
  const slot = document.createElement('mkt-slot');
  slot.setAttribute('style', 'display:contents');
  slot.appendChild(node);
  return slot;
}

/**
 * If the next adoptable node at the current hydration cursor is a
 * server-emitted `<mkt-slot>` (a multi-root branch wrapped by
 * `toSingleRoot` during SSR), claim it. Otherwise return null without
 * advancing the cursor.
 */
function claimSlotIfNext(): HTMLElement | null {
  const node = peekNext();
  return node && isMktSlot(node) ? (adoptNext() as HTMLElement) : null;
}

/**
 * Run a branch render and return its single root.
 *
 * Outside hydration the result is normalized via `toSingleRoot`. During
 * hydration the branch's nodes are adopted in place, so no normalization
 * happens; if the server wrapped a multi-root branch in `<mkt-slot>`, the
 * render runs inside the slot's adoption frame (the return value is
 * discarded — the adopted nodes are already the slot's children) and the
 * slot itself becomes the branch root.
 */
export function renderBranch(fn: () => Node): Node {
  // Branch/row setup runs untracked: the caller is always inside its own
  // render effect, and a signal read while building the branch must not
  // subscribe that effect (it would tear down and rebuild the branch on
  // every change). Reactive bindings inside the branch create their own
  // effects and stay live.
  return untrack(() => renderBranchTracked(fn));
}

function renderBranchTracked(fn: () => Node): Node {
  if (isHydrating()) {
    const slot = claimSlotIfNext();
    if (slot) {
      pushFrame(slot, 0);
      try {
        fn();
      } finally {
        popFrame();
      }
      return slot;
    }
    const result = fn();
    if (result.nodeType === DOCUMENT_FRAGMENT) {
      // The branch's nodes were adopted in place (the fragment itself is
      // empty). If the active adoption frame is a `<mkt-slot>` — the
      // caller's `_insert` navigated to a server-wrapped multi-root slot
      // and framed it before running us — that slot is the branch's
      // swappable root.
      const parent = currentFrameParent();
      if (isMktSlot(parent)) return parent as HTMLElement;
    }
    return result;
  }
  return toSingleRoot(fn());
}

/**
 * Hydration-time placement for a control-flow anchor comment. The server
 * serialized its own `<!--name-->` marker right after the helper's content;
 * when that comment is next at the adoption cursor, claim it and swap our
 * marker in so the DOM matches the server's structure. Otherwise insert the
 * marker at the cursor (or append to the frame's parent).
 *
 * Every hydration path must end with the marker attached: helpers anchor all
 * later updates on `marker.parentNode`, so a detached marker (e.g. from an
 * empty list, which adopts no nodes) silently ignores every future update.
 */
function anchorHydratedMarker(marker: Comment): void {
  const next = peekNext();
  if (next && next.nodeType === 8 && (next as Comment).data === marker.data) {
    adoptNext();
    next.parentNode!.replaceChild(marker, next);
    return;
  }
  const parent = next?.parentNode ?? currentFrameParent();
  if (!parent) return;
  if (next) parent.insertBefore(marker, next);
  else parent.appendChild(marker);
}

/**
 * Conditional rendering. Renders `render` when `when` is truthy,
 * otherwise renders `fallback`.
 *
 * The truthy value is passed to the render function for type narrowing.
 * The branch is rebuilt whenever that value changes (by `Object.is`); use
 * `() => !!user()` to rebuild only when its truthiness flips.
 *
 * Branches may return a fragment: single-child fragments unwrap, and
 * multi-root fragments are wrapped in a layout-invisible `<mkt-slot>`
 * (display: contents) so the branch can be swapped as one node.
 *
 * Options:
 *   - `keepAlive`: keep each branch mounted once shown and toggle visibility;
 *     `render` runs only for the first truthy value.
 *   - `static`: give branches no scope of their own. Effects and cleanups
 *     inside them live until the owner is disposed, so use it only for
 *     plain DOM. The compiler sets it for branches it can prove static.
 *
 * Usage:
 *   show(
 *     () => user(),
 *     (user) => <Profile user={user} />,
 *     () => <LoginPage />
 *   )
 */
export interface ShowOptions {
  /** Keep each branch mounted once shown and toggle visibility instead of unmounting. */
  keepAlive?: boolean;
  /** Give branches no scope of their own (compiler hint for plain static DOM). */
  static?: boolean;
}

export function show<T>(
  when: () => T | null | undefined | false | 0 | '',
  render: (value: NonNullable<T>) => Node,
  options?: ShowOptions,
): Node;
export function show<T>(
  when: () => T | null | undefined | false | 0 | '',
  render: (value: NonNullable<T>) => Node,
  fallback?: () => Node,
  options?: ShowOptions,
): Node;
export function show<T>(
  when: () => T | null | undefined | false | 0 | '',
  render: (value: NonNullable<T>) => Node,
  fallbackOrOptions?: (() => Node) | ShowOptions,
  maybeOptions?: ShowOptions,
): Node {
  let fallback: (() => Node) | undefined;
  let options: ShowOptions | undefined;
  if (typeof fallbackOrOptions === 'function') {
    fallback = fallbackOrOptions;
    options = maybeOptions;
  } else {
    options = fallbackOrOptions ?? maybeOptions;
  }
  if (options?.keepAlive) {
    return showKeepAlive(when, render, fallback);
  }

  let currentNode: Node = document.createComment('show');
  let currentScope: Scope | null = null;
  let currentBranch: 'render' | 'fallback' | 'none' = 'none';
  let currentValue: unknown = undefined;
  const scoped = !options?.static;
  // Branches outlive the effect run that mounts them (the effect re-runs
  // without swapping when the value is unchanged), so they belong to the
  // owner rather than the effect's per-run scope.
  const owner = getCurrentScope();

  renderEffect(() => runWithOwner(owner, () => {
    const value = when();
    const newBranch = value ? 'render' : fallback ? 'fallback' : 'none';

    // Keep the mounted branch unless it changed, or the truthy value
    // handed to `render` changed. `show(() => list().length > 0, ...)`
    // must not remount its subtree every time `list` changes.
    if (
      newBranch === currentBranch &&
      (newBranch !== 'render' || Object.is(value, currentValue))
    ) {
      if (isHydrating() && !currentNode.parentNode) {
        anchorHydratedMarker(currentNode as Comment);
      }
      return;
    }

    // Dispose previous scope
    if (currentScope) {
      currentScope.dispose();
      currentScope = null;
    }

    let newNode!: Node;

    if (value) {
      if (scoped) currentScope = createLazyScope(() => {
        newNode = renderBranch(() => render(value as NonNullable<T>));
      });
      else newNode = renderBranch(() => render(value as NonNullable<T>));
    } else if (fallback) {
      if (scoped) currentScope = createLazyScope(() => {
        newNode = renderBranch(fallback);
      });
      else newNode = renderBranch(fallback);
    } else {
      newNode = document.createComment('show:empty');
    }

    // Swap in DOM
    currentNode = _latestNode(currentNode);
    if (currentNode.parentNode) {
      currentNode.parentNode.replaceChild(newNode!, currentNode);
    } else if (isHydrating() && !newNode!.parentNode && newNode!.nodeType === 8) {
      anchorHydratedMarker(newNode as Comment);
    }
    currentNode = newNode!;
    currentBranch = newBranch;
    currentValue = value;
  }));

  return currentNode;
}

/**
 * keepAlive mode: render both branches on first visit, toggle `display: none`
 * on swap instead of unmounting. Effects inside each branch stay alive, so
 * input focus, scroll position, and in-flight queries persist across flips.
 *
 * Each branch is wrapped in a `display: contents` div so toggling visibility
 * doesn't introduce a layout box. Both wrappers stay in the DOM once created.
 * `render(value)` is called the first time `when` goes truthy; subsequent
 * truthy values do NOT re-run it - callers should read signals inside if
 * they want per-value updates.
 */
function showKeepAlive<T>(
  when: () => T | null | undefined | false | 0 | '',
  render: (value: NonNullable<T>) => Node,
  fallback?: () => Node,
): Node {
  const hydrating = isHydrating();
  const marker = document.createComment('show:keepAlive');
  // During hydration items are already in the real parent via adoption;
  // return the bare marker so `_insert`'s hydrate path (which doesn't
  // re-insert) doesn't leave an orphan fragment around.
  const container: Node = hydrating
    ? marker
    : (() => {
        const frag = document.createDocumentFragment();
        frag.appendChild(marker);
        return frag;
      })();

  let renderedWrapper: HTMLDivElement | null = null;
  let fallbackWrapper: HTMLDivElement | null = null;
  let hydrated = false;
  // Both branches are retained across runs, so they belong to the owner.
  const owner = getCurrentScope();

  renderEffect(() => runWithOwner(owner, () => {
    const value = when();

    // One-shot hydration path: adopt the SSR-rendered wrapper that matches
    // the current branch. Must run while the caller's `_insert` frame is
    // still active so `adoptNext()` pops the wrapper and `render()`'s JSX
    // picks up its children.
    if (hydrating && !hydrated) {
      hydrated = true;
      const adopted = adoptNext();
      const wrapper =
        adopted && adopted.nodeType === 1 && (adopted as Element).tagName.toUpperCase() === 'DIV'
          ? (adopted as HTMLDivElement)
          : null;
      if (wrapper) {
        pushFrame(wrapper, 0);
        try {
          if (value) {
            renderedWrapper = wrapper;
            // Return value discarded: the adopted node is already wrapper's
            // child. The call exists only to let render's JSX wire events.
            untrack(() => render(value as NonNullable<T>));
          } else if (fallback) {
            fallbackWrapper = wrapper;
            untrack(fallback);
          }
        } finally {
          popFrame();
        }
        anchorHydratedMarker(marker);
        return;
      }
      // Wrapper missing (falsy value with no fallback, so the server only
      // emitted the marker): anchor it, then fall through to the
      // fresh-build path so later truthy values have a parent to render into.
      anchorHydratedMarker(marker);
    }

    const parent = marker.parentNode;
    if (!parent) return;

    if (value) {
      if (!renderedWrapper) {
        renderedWrapper = document.createElement('div');
        renderedWrapper.style.display = 'contents';
        renderedWrapper.appendChild(untrack(() => render(value as NonNullable<T>)));
        parent.insertBefore(renderedWrapper, marker);
      }
      renderedWrapper.style.display = 'contents';
      if (fallbackWrapper) fallbackWrapper.style.display = 'none';
    } else {
      if (fallback && !fallbackWrapper) {
        fallbackWrapper = document.createElement('div');
        fallbackWrapper.style.display = 'contents';
        fallbackWrapper.appendChild(untrack(fallback));
        parent.insertBefore(fallbackWrapper, marker);
      }
      if (renderedWrapper) renderedWrapper.style.display = 'none';
      if (fallbackWrapper) fallbackWrapper.style.display = 'contents';
    }
  }));

  return container;
}

export interface EachOptions<T> {
  /**
   * Stable identity for reconciliation. Defaults to the item itself
   * (reference identity): a row is created/destroyed exactly when its
   * item reference enters/leaves the list, so content changes propagate
   * by giving the changed item a new reference. Rebuilding every item
   * (fresh API response, deep clone) therefore recreates every row.
   *
   * Pass a key when references churn but row identity should survive
   * (reorder, refetch). By default a reused row keeps the item it first
   * rendered with; pass `reactive: true` to receive a `ReadSignal<T>`
   * (`item()`) that updates in place whenever a reused key's item
   * reference changes (immutable edits, API refetches, index-keyed reuse).
   */
  key?: (item: T, index: number) => unknown;
  /** Mount once and never reconcile; the list source is not subscribed. */
  static?: boolean;
  /**
   * Pass each row a reactive `ReadSignal<T>` (`item()`) instead of a plain
   * value. When a row is reused by `key` and its item reference changes,
   * the row's DOM and scope stay mounted while its item signal updates
   * in place.
   */
  reactive?: boolean;
}

/**
 * List rendering with keyed reconciliation.
 *
 * Renders each item in the list using the render function.
 * Items are keyed by reference identity by default — see
 * `EachOptions.key` for when you must override this.
 *
 * Options may be passed as the third argument when no fallback is needed.
 *
 * Usage:
 *   each(
 *     () => items,
 *     (item, index) => <Card item={item} />,
 *     () => <EmptyState />,
 *     { key: (item) => item.id }
 *   )
 *
 *   each(() => items, (item) => <Card item={item} />, { key: (item) => item.id })
 *
 *   // Immutable data with DOM reuse (item is a ReadSignal<T>):
 *   each(() => rows(), (row) => <tr><td>{row().label}</td></tr>, {
 *     key: (row) => row.id,
 *     reactive: true,
 *   })
 */
export function each<T>(
  list: () => readonly T[],
  render: (item: ReadSignal<T>, index: () => number) => Node,
  options: EachOptions<T> & { reactive: true },
): Node;
export function each<T>(
  list: () => readonly T[],
  render: (item: ReadSignal<T>, index: () => number) => Node,
  fallback: (() => Node) | undefined,
  options: EachOptions<T> & { reactive: true },
): Node;
export function each<T>(
  list: () => readonly T[],
  render: (item: T, index: () => number) => Node,
  options?: EachOptions<T> & { reactive?: false },
): Node;
export function each<T>(
  list: () => readonly T[],
  render: (item: T, index: () => number) => Node,
  fallback?: () => Node,
  options?: EachOptions<T> & { reactive?: false },
): Node;
export function each<T>(
  list: () => readonly T[],
  render: ((item: T, index: () => number) => Node) | ((item: ReadSignal<T>, index: () => number) => Node),
  fallbackOrOptions?: (() => Node) | EachOptions<T>,
  maybeOptions?: EachOptions<T>,
): Node {
  let fallback: (() => Node) | undefined;
  let options: EachOptions<T> | undefined;
  if (typeof fallbackOrOptions === 'function') {
    fallback = fallbackOrOptions;
    options = maybeOptions;
  } else {
    options = fallbackOrOptions ?? maybeOptions;
  }
  const reactiveItem = !!options?.reactive;
  // During hydration the caller's `_insert` has already pushed a frame
  // for the real parent, so rendering each item inline lets its JSX
  // `cloneNode()` calls pop the SSR-rendered children via `adoptNext()`.
  // In that case we skip the fragment wrapper (items are already in the
  // real DOM) and splice the marker in after them so subsequent reactive
  // updates still have an anchor. Outside hydration we build into a
  // fragment — the caller flattens it into the real parent.
  const hydrating = isHydrating();
  const marker = document.createComment('each');
  const container: DocumentFragment | Comment = hydrating
    ? marker
    : (() => {
        const frag = document.createDocumentFragment();
        frag.appendChild(marker);
        return frag;
      })();

  type ItemEntry = {
    node: Node;
    scope: Scope | null;
    item: T;
    key: unknown;
    /** Null when the row function takes no index argument. */
    setIndex: ((index: number) => void) | null;
    /** Present when `options.reactive` is true. */
    setItem: ((item: T) => void) | null;
  };

  let entries: ItemEntry[] = [];
  let fallbackEntry: { node: Node; scope: Scope | null } | null = null;
  const keyFn = options?.key ?? ((item: T) => item);
  let hydrated = false;

  // A row function that declares only the item never sees the index, so
  // its rows skip the index signal and its two closures entirely.
  const usesIndex = render.length !== 1;

  const createEntry = (item: T, i: number, key: unknown): ItemEntry => {
    let node: Node;
    let itemArg: T | ReadSignal<T> = item;
    let setItem: ((next: T) => void) | null = null;
    if (reactiveItem) {
      const [getItem, setItemRaw] = signal<T>(item);
      itemArg = getItem;
      setItem = (next: T) => setItemRaw(() => next);
    }

    if (!usesIndex) {
      const scope = createLazyScope(() => {
        node = renderBranch(() => (render as (item: unknown) => Node)(itemArg));
      });
      return { node: node!, scope, item, key, setIndex: null, setItem };
    }
    let indexValue = i;
    let getIndex: (() => number) | null = null;
    let setIndexImpl: ((index: number) => void) | null = null;
    const index = () => {
      if (!getIndex) {
        const [get, set] = signal(indexValue);
        getIndex = get;
        setIndexImpl = set;
      }
      return getIndex();
    };
    const setIndex = (next: number) => {
      indexValue = next;
      setIndexImpl?.(next);
    };
    const scope = createLazyScope(() => {
      node = renderBranch(() => (render as (item: unknown, index: () => number) => Node)(itemArg, index));
    });
    return { node: node!, scope, item, key, setIndex, setItem };
  };

  if (options?.static) {
    const createStaticNode = (item: T, i: number): Node => {
      let node: Node;
      const index = () => i;
      const itemArg = reactiveItem ? signal<T>(item)[0] : item;
      createLazyScope(() => {
        node = untrack(() => (render as (item: unknown, index: () => number) => Node)(itemArg, index));
      });
      return node!;
    };
    const items = untrack(list);
    // While hydrating, rendering adopts the server's rows in place and the
    // fragments built here stay empty.
    const frag = document.createDocumentFragment();
    if (items.length === 0 && fallback) {
      let fallbackNode: Node;
      createLazyScope(() => {
        fallbackNode = untrack(fallback!);
      });
      if (!hydrating) frag.appendChild(fallbackNode!);
      return frag;
    }
    for (let i = 0; i < items.length; i++) {
      const node = createStaticNode(items[i], i);
      if (!hydrating) frag.appendChild(node);
    }
    return frag;
  }

  const disposeEntry = (entry: ItemEntry): void => {
    if (entry.node.parentNode) {
      entry.node.parentNode.removeChild(entry.node);
    }
    entry.scope?.dispose();
  };

  // Remove every row. When the rows (plus our marker) are the parent's
  // only children, one `textContent = ''` replaces N `removeChild` calls.
  // Rows are kept contiguous before the marker, so the ends suffice to
  // check that; reading `childNodes` would make the DOM maintain a live
  // child list for every later mutation of the parent.
  const clearEntries = (parent: Node): void => {
    if (
      entries.length > 1 &&
      parent.lastChild === marker &&
      parent.firstChild === entries[0].node &&
      entries[entries.length - 1].node.nextSibling === marker
    ) {
      parent.textContent = '';
      parent.appendChild(marker);
      for (const entry of entries) entry.scope?.dispose();
    } else {
      for (const entry of entries) disposeEntry(entry);
    }
    entries = [];
  };

  // Rows are reused across runs, so they belong to the owner rather than
  // the effect's per-run scope.
  const owner = getCurrentScope();

  renderEffect(() => runWithOwner(owner, () => {
    const items = list();

    // One-shot hydration path. Must run on the first effect invocation
    // while the caller's adoption frame is still active — subsequent
    // runs fire from signal changes long after `_insert` has popped.
    if (hydrating && !hydrated) {
      hydrated = true;
      if (items.length === 0) {
        // Adopt the server-rendered fallback (if any) in place.
        if (fallback) {
          let fallbackNode: Node;
          const scope = createLazyScope(() => {
            fallbackNode = renderBranch(fallback!);
          });
          fallbackEntry = { node: fallbackNode!, scope };
        }
      } else {
        // The adopted items are already in the real parent via
        // cloneNode → adoptNext.
        const fresh: ItemEntry[] = new Array(items.length);
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          fresh[i] = createEntry(item, i, keyFn(item, i));
        }
        entries = fresh;
      }
      // The cursor now sits just past the adopted rows / fallback, where
      // the server put its `<!--each-->` marker.
      anchorHydratedMarker(marker);
      return;
    }

    const parent = marker.parentNode;
    if (!parent) return;

    if (__DEV__) {
      for (const entry of entries) entry.node = _latestNode(entry.node);
      if (fallbackEntry) fallbackEntry.node = _latestNode(fallbackEntry.node);
    }

    // Remove fallback if it exists
    if (fallbackEntry) {
      if (fallbackEntry.node.parentNode) {
        fallbackEntry.node.parentNode.removeChild(fallbackEntry.node);
      }
      fallbackEntry.scope?.dispose();
      fallbackEntry = null;
    }

    if (items.length === 0) {
      clearEntries(parent);
      if (!fallback) return;

      let fallbackNode: Node;
      const scope = createLazyScope(() => {
        fallbackNode = renderBranch(fallback!);
      });
      parent.insertBefore(fallbackNode!, marker);
      fallbackEntry = { node: fallbackNode!, scope };
      return;
    }

    // Fast path: fresh list. Skip LIS bookkeeping, batch DOM writes into one
    // DocumentFragment insert. Cuts 10k insertBefore calls → 1.
    if (entries.length === 0) {
      const fresh: ItemEntry[] = new Array(items.length);
      const frag = document.createDocumentFragment();
      const seenKeys = __DEV__ ? new Set<unknown>() : null;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const key = keyFn(item, i);
        if (__DEV__) {
          if (seenKeys!.has(key)) {
            console.warn(
              `[mikata] Duplicate key "${String(key)}" in each(). ` +
              `Duplicate keys will cause rendering issues. ` +
              `Provide a unique key function via the options argument.`
            );
          }
          seenKeys!.add(key);
        }
        const entry = createEntry(item, i, key);
        fresh[i] = entry;
        frag.appendChild(entry.node);
      }
      parent.insertBefore(frag, marker);
      entries = fresh;
      return;
    }

    if (__DEV__) {
      const newKeys = new Set<unknown>();
      for (let i = 0; i < items.length; i++) {
        const key = keyFn(items[i], i);
        if (newKeys.has(key)) {
          console.warn(
            `[mikata] Duplicate key "${String(key)}" in each(). ` +
            `Duplicate keys will cause rendering issues. ` +
            `Provide a unique key function via the options argument.`
          );
        }
        newKeys.add(key);
      }
    }

    // Skip the common prefix and suffix. An append, a removal or an edit
    // in place leaves most rows where they are, and those need no map
    // lookups, moves or index updates; only the middle is reconciled.
    const oldLength = entries.length;
    const newLength = items.length;
    let start = 0;
    let oldEnd = oldLength - 1;
    let newEnd = newLength - 1;
    while (
      start <= oldEnd && start <= newEnd &&
      entries[start].key === keyFn(items[start], start)
    ) {
      if (reactiveItem) {
        const entry = entries[start];
        const nextItem = items[start];
        if (!Object.is(entry.item, nextItem)) {
          entry.item = nextItem;
          entry.setItem!(nextItem);
        }
      }
      start++;
    }
    while (
      oldEnd >= start && newEnd >= start &&
      entries[oldEnd].key === keyFn(items[newEnd], newEnd)
    ) {
      if (reactiveItem) {
        const entry = entries[oldEnd];
        const nextItem = items[newEnd];
        if (!Object.is(entry.item, nextItem)) {
          entry.item = nextItem;
          entry.setItem!(nextItem);
        }
      }
      oldEnd--;
      newEnd--;
    }

    const newEntries: ItemEntry[] = new Array(newLength);
    for (let i = 0; i < start; i++) newEntries[i] = entries[i];
    const shift = newLength - oldLength;
    for (let i = newEnd + 1; i < newLength; i++) {
      const entry = entries[i - shift];
      if (shift !== 0) entry.setIndex?.(i);
      newEntries[i] = entry;
    }
    const anchor: Node = newEnd + 1 < newLength ? newEntries[newEnd + 1].node : marker;

    if (start > oldEnd) {
      // Pure insertion between prefix and suffix, as one DOM insert.
      const frag = document.createDocumentFragment();
      for (let i = start; i <= newEnd; i++) {
        const item = items[i];
        const entry = createEntry(item, i, keyFn(item, i));
        newEntries[i] = entry;
        frag.appendChild(entry.node);
      }
      parent.insertBefore(frag, anchor);
    } else if (start > newEnd) {
      // Pure removal.
      for (let i = start; i <= oldEnd; i++) disposeEntry(entries[i]);
    } else {
      // Build old-key -> oldIndex map for the middle using cached keys.
      const oldKeyToIndex = new Map<unknown, number>();
      for (let i = start; i <= oldEnd; i++) {
        oldKeyToIndex.set(entries[i].key, i);
      }

      // `sources[j]` is the oldIndex for newEntries[start + j], or -1 if
      // that entry is freshly created.
      const middleLength = newEnd - start + 1;
      const sources: number[] = new Array(middleLength);
      const reused = new Uint8Array(oldEnd - start + 1);
      let reusedCount = 0;
      let moved = false;
      let maxOldIndexSoFar = -1;

      for (let i = start; i <= newEnd; i++) {
        const item = items[i];
        const key = keyFn(item, i);
        const oldIndex = oldKeyToIndex.get(key);
        if (oldIndex !== undefined && !reused[oldIndex - start]) {
          reused[oldIndex - start] = 1;
          reusedCount++;
          if (oldIndex < maxOldIndexSoFar) moved = true;
          else maxOldIndexSoFar = oldIndex;
          const entry = entries[oldIndex];
          entry.key = key;
          entry.setIndex?.(i);
          if (reactiveItem && !Object.is(entry.item, item)) {
            entry.item = item;
            entry.setItem!(item);
          }
          newEntries[i] = entry;
          sources[i - start] = oldIndex;
        } else {
          newEntries[i] = createEntry(item, i, key);
          sources[i - start] = -1;
        }
      }

      if (reusedCount === 0) {
        // Zero middle items reused: skip LIS and batch the new nodes into
        // one DocumentFragment. When replacing the entire list, clearEntries()
        // can clear the parent with a single `textContent = ''`.
        if (start === 0 && oldEnd === oldLength - 1) {
          clearEntries(parent);
        } else {
          for (let i = start; i <= oldEnd; i++) disposeEntry(entries[i]);
        }
        const frag = document.createDocumentFragment();
        for (let i = start; i <= newEnd; i++) frag.appendChild(newEntries[i].node);
        parent.insertBefore(frag, anchor);
      } else {
        // Dispose removed entries (any old middle entry not reused).
        for (let i = start; i <= oldEnd; i++) {
          if (!reused[i - start]) disposeEntry(entries[i]);
        }

        if (!moved) {
          // Reused items are already in increasing order: only insert fresh
          // nodes without running LIS.
          let nextRef: Node = anchor;
          for (let j = middleLength - 1; j >= 0; j--) {
            const node = newEntries[start + j].node;
            if (sources[j] === -1) parent.insertBefore(node, nextRef);
            nextRef = node;
          }
        } else {
          // Compute LIS of `sources` (ignoring -1 entries). Any reused entry
          // whose index sits in the LIS is already in the correct relative DOM
          // position and doesn't need to move — only non-LIS entries and
          // freshly-created entries are inserted, so swapping two rows moves
          // at most two nodes however long the list is.
          const lisIndices = longestIncreasingSubsequence(sources);
          let lisPtr = lisIndices.length - 1;
          let nextRef: Node = anchor;
          for (let j = middleLength - 1; j >= 0; j--) {
            const node = newEntries[start + j].node;
            if (sources[j] !== -1 && lisPtr >= 0 && lisIndices[lisPtr] === j) {
              // In the LIS: leave in place, but it still anchors nextRef for
              // items to its left. DOM order of LIS nodes is already correct
              // relative to each other because LIS is increasing in oldIndex.
              lisPtr--;
            } else if (node.nextSibling !== nextRef) {
              parent.insertBefore(node, nextRef);
            }
            nextRef = node;
          }
        }
      }
    }

    entries = newEntries;
  }));

  return container;
}

/**
 * Patience-sort LIS over an array of oldIndex values. Entries with value -1
 * are treated as "not present in old list" and skipped. Returns the indices
 * (positions in `arr`) whose values form a longest strictly-increasing run.
 * O(n log n); adapted from the classic Vue 3 implementation.
 */
function longestIncreasingSubsequence(arr: readonly number[]): number[] {
  const n = arr.length;
  const predecessors: number[] = new Array(n);
  const tailIndices: number[] = [];

  for (let i = 0; i < n; i++) {
    const v = arr[i];
    if (v === -1) continue;

    const lastTail = tailIndices[tailIndices.length - 1];
    if (tailIndices.length === 0 || arr[lastTail] < v) {
      predecessors[i] = lastTail ?? -1;
      tailIndices.push(i);
      continue;
    }

    let lo = 0;
    let hi = tailIndices.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[tailIndices[mid]] < v) lo = mid + 1;
      else hi = mid;
    }
    if (v < arr[tailIndices[lo]]) {
      predecessors[i] = lo > 0 ? tailIndices[lo - 1] : -1;
      tailIndices[lo] = i;
    }
  }

  // Reconstruct by walking predecessors back from the last tail.
  let u = tailIndices.length;
  if (u === 0) return tailIndices;
  let v = tailIndices[u - 1];
  while (u-- > 0) {
    tailIndices[u] = v;
    v = predecessors[v];
  }
  return tailIndices;
}

/**
 * Switch/match rendering. Renders the matching case based on value.
 * Cases are optional: a value with no matching case uses `default`, or
 * renders nothing (with a dev warning) when there is none.
 *
 * Usage:
 *   switchMatch(
 *     () => status,
 *     {
 *       loading: () => <Spinner />,
 *       error: () => <ErrorIcon />,
 *       success: () => <CheckIcon />,
 *     }
 *   )
 */
export function switchMatch<T extends string | number>(
  value: () => T,
  cases: Partial<Record<T, () => Node>> & { default?: () => Node }
): Node {
  let currentNode: Node = document.createComment('switch');
  let currentScope: Scope | null = null;
  let currentCase: T | 'default' | null = null;
  const owner = getCurrentScope();

  renderEffect(() => runWithOwner(owner, () => {
    const val = value();

    if (val === currentCase) return;

    // Dispose previous
    if (currentScope) {
      currentScope.dispose();
      currentScope = null;
    }

    // Own properties only: a value like "toString" or "constructor" must
    // fall back to `default`, not pick up an Object.prototype method.
    const renderFn =
      (Object.prototype.hasOwnProperty.call(cases, val)
        ? (cases as Record<PropertyKey, (() => Node) | undefined>)[val]
        : undefined) ?? cases.default;
    let newNode!: Node;

    if (renderFn) {
      currentScope = createLazyScope(() => {
        newNode = renderBranch(renderFn);
      });
    } else {
      if (__DEV__) {
        console.warn(
          `[mikata] switchMatch() received value "${String(val)}" but no matching case or default was provided. ` +
          `Nothing will be rendered.`
        );
      }
      newNode = document.createComment('switch:empty');
    }

    currentNode = _latestNode(currentNode);
    if (currentNode.parentNode) {
      currentNode.parentNode.replaceChild(newNode!, currentNode);
    } else if (isHydrating() && !newNode!.parentNode && newNode!.nodeType === 8) {
      anchorHydratedMarker(newNode as Comment);
    }
    currentNode = newNode!;
    currentCase = val;
  }));

  return currentNode;
}

type AnyComponent = (props: Record<string, unknown>) => Node | null;

interface DynamicProps {
  component: AnyComponent | null | undefined;
  [key: string]: unknown;
}

/**
 * Render a component whose identity can change at runtime. Reads
 * `props.component` reactively and re-instantiates when it changes,
 * forwarding all other props to the new component through reactive getters.
 *
 * The `component` prop may be `null`/`undefined` to render nothing.
 *
 * Usage:
 *   const [kind, setKind] = signal<'button' | 'link'>('button');
 *   const Current = computed(() => kind() === 'button' ? Button : Link);
 *   <Dynamic component={Current()} label="Click" onClick={handle} />
 */
export function Dynamic(props: DynamicProps): Node {
  // Forward every prop except `component` via getter, so the inner component
  // sees live values even though we only build this bag once.
  const forwarded: Record<string, unknown> = {};
  for (const key of Object.keys(props)) {
    if (key === 'component') continue;
    Object.defineProperty(forwarded, key, {
      get: () => props[key],
      enumerable: true,
      configurable: true,
    });
  }

  let currentNode: Node = document.createComment('dynamic');
  let currentComp: AnyComponent | null | undefined = undefined;
  let currentScope: Scope | null = null;
  const owner = getCurrentScope();

  renderEffect(() => runWithOwner(owner, () => {
    const Comp = props.component;
    if (Comp === currentComp) {
      if (isHydrating() && !currentNode.parentNode) {
        anchorHydratedMarker(currentNode as Comment);
      }
      return;
    }

    if (currentScope) {
      currentScope.dispose();
      currentScope = null;
    }
    // Also dispose the previous rendered node's component scope if it was one.
    currentNode = _latestNode(currentNode);
    disposeComponent(currentNode);

    let newNode: Node;
    if (!Comp) {
      newNode = document.createComment('dynamic:empty');
    } else {
      let instance: Node | null = null;
      currentScope = createLazyScope(() => {
        instance = renderBranch(() => _createComponent(Comp, forwarded));
      });
      newNode = instance!;
    }

    if (currentNode.parentNode) {
      currentNode.parentNode.replaceChild(newNode, currentNode);
    } else if (isHydrating() && !newNode.parentNode && newNode.nodeType === 8) {
      anchorHydratedMarker(newNode as Comment);
    }
    currentNode = newNode;
    currentComp = Comp;
  }));

  return currentNode;
}
