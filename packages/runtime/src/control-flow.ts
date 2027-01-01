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
import { _createComponent } from './component';
import {
  isHydrating,
  adoptNext,
  atEmptyBranch,
  claimText,
  pushFrame,
  popFrame,
  peekNext,
  currentFrameParent,
  insertAtCursor,
  enteredSlot,
  getAdoptedNodes,
  isDetachedRoot,
  markRoot,
  markRow,
  noteSlot,
  placeBranch,
  placeDetached,
  placeEmptyBranch,
  placeListMarker,
  setAdoptedNodes,
  takeBranchMark,
  withinBranch,
  withinList,
  withoutHydration,
} from './adopt';
import { createSlot, isMktSlot, settle } from './dom';
import { isSSR } from './env';
import {
  _heldRoot,
  _holdNode,
  _swapNode,
  firstNodeOf,
  followNode,
  holdSlot,
  moveHolders,
  parentOfMarker,
  placeNode,
  removeNode,
  setContent,
  type NodeHolder,
} from './replaced-nodes';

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
 * (display: contents), so a branch is one node in the server's HTML too. In `<select>` and
 * SVG, `placeNode` puts a marker in its place (see `unwrapSlot`).
 */
function toSingleRoot(node: Node): Node {
  if (node.nodeType !== DOCUMENT_FRAGMENT) return node;
  let root: Node;
  const count = node.childNodes.length;
  if (count === 1) root = node.firstChild!;
  else if (count === 0) root = document.createComment('empty');
  else root = createSlot([node]);
  moveHolders(node, root);
  if (count > 1) holdSlot(root);
  return root;
}

/**
 * If the next adoptable node at the current hydration cursor is a
 * server-emitted `<mkt-slot>` (a multi-root branch wrapped by
 * `toSingleRoot` during SSR), claim it. Otherwise return null without
 * advancing the cursor.
 *
 * A caller that navigated to a slot has entered it already. If that is this
 * branch's own, a slot at the cursor belongs to something inside the branch.
 */
function claimSlotIfNext(): HTMLElement | null {
  const entered = enteredSlot();
  if (entered && takeBranchMark(entered)) return null;
  if (!isMktSlot(peekNext())) return null;
  const slot = adoptNext() as HTMLElement;
  takeBranchMark(slot);
  return slot;
}

/**
 * Run a branch render and return its single root.
 *
 * Outside hydration the result is normalized via `toSingleRoot`. During
 * hydration the branch's nodes are adopted in place, and the root is the one
 * the server's `toSingleRoot` left in the page (see `adoptedRoot`). If that is
 * a `<mkt-slot>` the caller has not entered yet, the render runs inside the
 * slot's adoption frame (the return value is discarded — the adopted nodes are
 * already the slot's children) and the slot itself becomes the branch root.
 *
 * `isRow` is for rows of a list, which only ever removes what the branch rendered.
 */
export function renderBranch(fn: () => Node, isRow = false): Node {
  // Branch/row setup runs untracked: the caller is always inside its own
  // render effect, and a signal read while building the branch must not
  // subscribe that effect (it would tear down and rebuild the branch on
  // every change). Reactive bindings inside the branch create their own
  // effects and stay live.
  return untrack(() => renderBranchTracked(fn, isRow));
}

/** A branch may return a node from a prop, which has not taken its place yet. */
function placeResult(result: Node): Node {
  if (isDetachedRoot(result)) placeDetached(result);
  return result;
}

/**
 * The hydration counterpart of `toSingleRoot`: the node in the page that a
 * branch's `result` was rendered as on the server. If the server rendered
 * something else, `result` takes its place.
 */
function adoptedRoot(result: Node, isRow: boolean): Node {
  const nodes = getAdoptedNodes(result);
  if (nodes.length > 1) {
    // The caller's `_insert` navigated to the `<mkt-slot>` around the branch
    // and framed it before running us.
    const parent = currentFrameParent();
    if (!isRow && isMktSlot(parent)) {
      settle(parent!, nodes, null, null);
      return parent!;
    }
    const slot = createSlot([]);
    const first = nodes.find((node) => node.parentNode === parent);
    if (first) parent!.insertBefore(slot, first);
    else placeBranch(slot);
    for (const node of nodes) placeNode(slot, node, null);
    moveHolders(result, slot);
    holdSlot(slot);
    noteSlot(slot);
    return slot;
  }
  if (nodes.length === 0) {
    const marker = document.createComment('empty');
    placeEmptyBranch(marker);
    return marker;
  }
  const root = nodes[0]!;
  // Elements claim their server node when they are built. Text and comments do
  // not, and may still be in the fragment that was built for them.
  if (root.parentNode && root.parentNode.nodeType !== DOCUMENT_FRAGMENT) return root;
  if (root.nodeType === 8) {
    anchorHydratedMarker(root as Comment);
    return root;
  }
  const text = root.nodeType === 3 ? claimText((root as Text).data) : null;
  if (!text) placeBranch(root);
  return text ?? root;
}

function renderBranchTracked(fn: () => Node, isRow: boolean): Node {
  if (isHydrating()) {
    const slot = claimSlotIfNext();
    if (slot) {
      pushFrame(slot, 0, true);
      try {
        settle(slot, [placeResult(fn())], null, null);
      } finally {
        popFrame();
      }
      return slot;
    }
    const render = (): Node => adoptedRoot(placeResult(fn()), isRow);
    // All of a slot that the caller has entered may be this branch's.
    return isRow || atEmptyBranch() || !enteredSlot() ? withinBranch(render) : render();
  }
  const root = toSingleRoot(fn());
  if (isSSR()) {
    if (isRow) markRow(root);
    else markRoot(root, 'branch');
  }
  return root;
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
export function anchorHydratedMarker(marker: Comment): void {
  const next = peekNext();
  if (next && next.nodeType === 8 && (next as Comment).data === marker.data) {
    adoptNext();
    next.parentNode!.replaceChild(marker, next);
    return;
  }
  insertAtCursor(marker);
}

/** Hydrate a list: `adopt` claims the server's rows and returns them; `marker` goes after them. */
function adoptList(marker: Comment, adopt: () => NodeHolder[]): void {
  const rows = withinList(marker.data, adopt);
  placeListMarker(marker);
  setAdoptedNodes(marker, [...rows.map((row) => row.node), marker]);
}

/**
 * Server only: the content of a list that was empty until its data arrived is
 * about to go in front of its `marker`. If that is the root of something, wrap
 * it like `toSingleRoot` does with a list that has rows from the start, since
 * that is what the client looks for. The serializer knows where it may not be
 * an element.
 */
export function growOnServer(marker: NodeHolder): void {
  const { node, outer } = marker;
  if (outer?.node !== node) return;
  const slot = createSlot([]);
  _swapNode(outer, slot);
  slot.appendChild(node);
}

/** Put a freshly rendered branch in place of the current one. */
function swapBranch(current: NodeHolder, next: Node): void {
  // The first branch of a hydrated page has nothing in the page to replace.
  if (
    isHydrating() && !current.node.parentNode && !next.parentNode && next.nodeType === 8
  ) {
    placeEmptyBranch(next as Comment);
  }
  _swapNode(current, next);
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

  let currentScope: Scope | null = null;
  let currentBranch: 'render' | 'fallback' | 'none' = 'none';
  let currentValue: unknown = undefined;
  // The server has to know when a branch ends (see `markRoot`).
  const scoped = !options?.static || isSSR();
  // Branches outlive the effect run that mounts them (the effect re-runs
  // without swapping when the value is unchanged), so they belong to the
  // owner rather than the effect's per-run scope.
  const owner = getCurrentScope();
  const current = _holdNode(document.createComment('show'), owner);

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
      if (isHydrating() && !current.node.parentNode) {
        placeEmptyBranch(current.node as Comment);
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

    swapBranch(current, newNode);
    currentBranch = newBranch;
    currentValue = value;
  }));

  return _heldRoot(current);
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
  setContent(marker, () => getContent().slice(0, -1));
  let hydrated = false;
  // Both branches are retained across runs, so they belong to the owner.
  const owner = getCurrentScope();
  const onServer = isSSR() ? _holdNode(marker, owner) : null;

  renderEffect(() => runWithOwner(owner, () => {
    const value = when();

    // One-shot hydration path: adopt the SSR-rendered wrapper that matches
    // the current branch. Must run while the caller's `_insert` frame is
    // still active so `adoptNext()` pops the wrapper and `render()`'s JSX
    // picks up its children.
    if (hydrating && !hydrated) {
      hydrated = true;
      const next = peekNext();
      const wrapper =
        next && next.nodeType === 1 && (next as Element).tagName.toUpperCase() === 'DIV'
          ? (next as HTMLDivElement)
          : null;
      if (wrapper && (value || fallback)) {
        adoptNext();
        pushFrame(wrapper, 0, true);
        try {
          if (value) {
            renderedWrapper = wrapper;
            // The adopted node is already wrapper's child. The call exists
            // only to let render's JSX wire events.
            settle(wrapper, [placeResult(untrack(() => render(value as NonNullable<T>)))], null, null);
          } else if (fallback) {
            fallbackWrapper = wrapper;
            settle(wrapper, [placeResult(untrack(fallback))], null, null);
          }
        } finally {
          popFrame();
        }
        placeListMarker(marker);
        setAdoptedNodes(marker, [wrapper, marker]);
        return;
      }
      // The client or the server renders nothing. Anchor the marker, which
      // removes a wrapper of the server, and build what the client has.
      placeListMarker(marker);
      if (value || fallback) withoutHydration(() => toggle(value));
      setAdoptedNodes(marker, getContent());
      return;
    }
    toggle(value);
  }));

  function getContent(): Node[] {
    return [renderedWrapper, fallbackWrapper, marker].filter((node) => node !== null);
  }

  function toggle(value: T | null | undefined | false | 0 | ''): void {

    if (onServer && !renderedWrapper && !fallbackWrapper && (value || fallback)) growOnServer(onServer);
    const parent = parentOfMarker(marker);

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
  }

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

  // A row or fallback always has our marker next to it, so nothing outside can
  // have it as its root, but something inside may swap it.
  type ItemEntry = NodeHolder & {
    item: T;
    key: unknown;
    /** Null when the row function takes no index argument. */
    setIndex: ((index: number) => void) | null;
    /** Present when `options.reactive` is true. */
    setItem: ((item: T) => void) | null;
  };

  let entries: ItemEntry[] = [];
  let fallbackEntry: NodeHolder | null = null;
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
        node = renderBranch(() => (render as (item: unknown) => Node)(itemArg), true);
      });
      return followNode({ node: node!, scope, outer: null, item, key, setIndex: null, setItem });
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
      node = renderBranch(() => (render as (item: unknown, index: () => number) => Node)(itemArg, index), true);
    });
    return followNode({ node: node!, scope, outer: null, item, key, setIndex, setItem });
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
    const adopted: Node[] = [];
    if (hydrating) setAdoptedNodes(frag, adopted);
    if (items.length === 0 && fallback) {
      let fallbackNode: Node;
      createLazyScope(() => {
        fallbackNode = untrack(fallback!);
      });
      if (hydrating) adopted.push(...getAdoptedNodes(fallbackNode!));
      else frag.appendChild(fallbackNode!);
      return frag;
    }
    for (let i = 0; i < items.length; i++) {
      const node = createStaticNode(items[i], i);
      if (hydrating) adopted.push(...getAdoptedNodes(node));
      else frag.appendChild(node);
    }
    return frag;
  }

  setContent(marker, (onlyFirst) => {
    const rows = fallbackEntry ? [fallbackEntry] : entries;
    return (onlyFirst ? rows.slice(0, 1) : rows).map((row) => row.node);
  });

  const disposeEntry = (entry: ItemEntry): void => {
    removeNode(entry.node);
    endEntry(entry);
  };
  const endEntry = (entry: NodeHolder): void => {
    entry.scope?.dispose();
    entry.ended = true;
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
      parent.firstChild === firstNodeOf(entries[0].node) &&
      entries[entries.length - 1].node.nextSibling === marker
    ) {
      parent.textContent = '';
      parent.appendChild(marker);
      entries.forEach(endEntry);
    } else {
      for (const entry of entries) disposeEntry(entry);
    }
    entries = [];
  };

  // Rows are reused across runs, so they belong to the owner rather than
  // the effect's per-run scope.
  const owner = getCurrentScope();
  const onServer = isSSR() ? _holdNode(marker, owner) : null;
  // A row without a scope does not know that the list is gone.
  owner?.addCleanup(() => {
    for (const entry of entries) entry.ended = true;
    if (fallbackEntry) fallbackEntry.ended = true;
  });

  renderEffect(() => runWithOwner(owner, () => {
    const items = list();

    // One-shot hydration path. Must run on the first effect invocation
    // while the caller's adoption frame is still active — subsequent
    // runs fire from signal changes long after `_insert` has popped.
    if (hydrating && !hydrated) {
      hydrated = true;
      adoptList(marker, () => {
        if (items.length === 0) {
          // Adopt the server-rendered fallback (if any) in place.
          if (!fallback) return [];
          let fallbackNode: Node;
          const scope = createLazyScope(() => {
            fallbackNode = renderBranch(fallback!, true);
          });
          fallbackEntry = followNode({ node: fallbackNode!, scope, outer: null });
          return [fallbackEntry];
        }
        // The adopted items are already in the real parent via
        // cloneNode → adoptNext.
        const fresh: ItemEntry[] = new Array(items.length);
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          fresh[i] = createEntry(item, i, keyFn(item, i));
        }
        entries = fresh;
        return fresh;
      });
      return;
    }

    if (onServer && !fallbackEntry && entries.length === 0 && (items.length > 0 || fallback)) {
      growOnServer(onServer);
    }
    const parent = parentOfMarker(marker);

    // Remove fallback if it exists
    if (fallbackEntry) {
      removeNode(fallbackEntry.node);
      endEntry(fallbackEntry);
      fallbackEntry = null;
    }

    if (items.length === 0) {
      clearEntries(parent);
      if (!fallback) return;

      let fallbackNode: Node;
      const scope = createLazyScope(() => {
        fallbackNode = renderBranch(fallback!);
      });
      fallbackEntry = followNode({ node: fallbackNode!, scope, outer: null });
      placeNode(parent, fallbackNode!, marker);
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
        placeNode(frag, entry.node, null);
      }
      placeNode(parent, frag, marker);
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
    const anchor: Node = newEnd + 1 < newLength ? firstNodeOf(newEntries[newEnd + 1].node) : marker;

    if (start > oldEnd) {
      // Pure insertion between prefix and suffix, as one DOM insert.
      const frag = document.createDocumentFragment();
      for (let i = start; i <= newEnd; i++) {
        const item = items[i];
        const entry = createEntry(item, i, keyFn(item, i));
        newEntries[i] = entry;
        placeNode(frag, entry.node, null);
      }
      placeNode(parent, frag, anchor);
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
        for (let i = start; i <= newEnd; i++) placeNode(frag, newEntries[i].node, null);
        placeNode(parent, frag, anchor);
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
            let node = newEntries[start + j].node;
            if (sources[j] === -1) node = placeNode(parent, node, nextRef);
            nextRef = firstNodeOf(node);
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
            let node = newEntries[start + j].node;
            if (sources[j] !== -1 && lisPtr >= 0 && lisIndices[lisPtr] === j) {
              // In the LIS: leave in place, but it still anchors nextRef for
              // items to its left. DOM order of LIS nodes is already correct
              // relative to each other because LIS is increasing in oldIndex.
              lisPtr--;
            } else if (node.nextSibling !== nextRef) {
              node = placeNode(parent, node, nextRef);
            }
            nextRef = firstNodeOf(node);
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
  let currentScope: Scope | null = null;
  let currentCase: T | 'default' | null = null;
  const owner = getCurrentScope();
  const current = _holdNode(document.createComment('switch'), owner);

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

    swapBranch(current, newNode);
    currentCase = val;
  }));

  return _heldRoot(current);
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

  let currentComp: AnyComponent | null | undefined = undefined;
  let currentScope: Scope | null = null;
  const owner = getCurrentScope();
  const current = _holdNode(document.createComment('dynamic'), owner);

  renderEffect(() => runWithOwner(owner, () => {
    const Comp = props.component;
    if (Comp === currentComp) {
      if (isHydrating() && !current.node.parentNode) {
        placeEmptyBranch(current.node as Comment);
      }
      return;
    }

    // This disposes the component too. Not by its node: that may carry the
    // scope of a component around us, whose root it is as well.
    if (currentScope) {
      currentScope.dispose();
      currentScope = null;
    }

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

    swapBranch(current, newNode);
    currentComp = Comp;
  }));

  return _heldRoot(current);
}
