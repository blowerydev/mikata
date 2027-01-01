/**
 * Hydration adoption cursor.
 *
 * During `hydrate()` the runtime needs to reuse the DOM nodes the server
 * already produced instead of building fresh ones. The cursor tracks, for
 * each open parent, which child should be claimed by the next template
 * `cloneNode` or `adoptElement` call.
 *
 * Shape:
 *   cursorStack = [{ parent, next }, { parent, next }, ...]
 *
 * `parent` is a DOM node whose children are candidates for adoption;
 * `next` is the next unclaimed child (walked by `nextSibling`, so each
 * step is O(1) — indexing `childNodes` or snapshotting the remaining
 * children would make hydrating a long list quadratic). Pushing a parent
 * while adopting lets nested components descend into their adopted root
 * without colliding with sibling adoption.
 */

import { onCleanup } from '@mikata/reactivity';
import { hidesSlots, holdSlot, unwrapSlot } from './replaced-nodes';

interface Frame {
  parent: Node;
  next: Node | null;
  /** The first node that belongs to someone else, if any. */
  end: Node | null;
  /** While rows are claimed: the text of the comment after them. */
  listEnd: string | null;
  /** Whether the server may have rendered other elements here than the client does. */
  mayDiffer: boolean;
}

let hydrating = false;
const stack: Frame[] = [];

export function isHydrating(): boolean {
  return hydrating;
}

/**
 * Attribute of elements with a `<mkt-slot>` as a child that the server wrote as
 * comments: `<!--mkt-slot ...-->` and `<!--/mkt-slot-->`. Those around the nodes
 * of a dynamic slot always are, so that CSS applies before hydration as it does
 * after. So are those in tables, `<select>`, SVG and the like, where the HTML
 * parser would move or drop the element, or its content would not show.
 */
const SLOTS_ATTRIBUTE = 'data-mkt-slots';

/** Slots that may be where they hide their content. They are unwrapped when hydration ends. */
let slotsToUnwrap: Node[] = [];

/** Note a node that was put in the page during hydration, in case it is such a slot. */
export function noteSlot(node: Node): void {
  if ((node as Element).localName === 'mkt-slot') slotsToUnwrap.push(node);
}

/**
 * Move `node`, in front of `before` in `parent`. A browser that can, keeps its
 * state: focus, the page in an `<iframe>`, running animations.
 */
export function moveNode(parent: Node, node: Node, before: Node | null): void {
  const target = parent as Node & { moveBefore?: (node: Node, before: Node | null) => void };
  if (target.moveBefore && target.isConnected && node.isConnected) target.moveBefore(node, before);
  else target.insertBefore(node, before);
}

const isSlotEnd = (node: Node | null): boolean =>
  node?.nodeType === 8 && (node as Comment).data === '/mkt-slot';

/** Put the nodes between each pair of such comments in a `<mkt-slot>`, so that it is one node. */
function restoreSlots(parent: Element): void {
  parent.removeAttribute(SLOTS_ATTRIBUTE);
  let target = parent;
  for (let node = parent.firstChild; node; ) {
    const next: ChildNode | null = node.nextSibling;
    const tag = node.nodeType === 8 ? (node as Comment).data : '';
    if (tag === 'mkt-slot' && target === parent && next && isSlotEnd(next.nextSibling)) {
      // Most often text. It is one node already, now that it is parsed apart from other text.
      const end = next.nextSibling!;
      const after = end.nextSibling;
      parent.removeChild(node);
      parent.removeChild(end);
      node = after;
      continue;
    }
    if (/^mkt-slot(?= |$)/.test(tag)) {
      const slot = document.createElement('mkt-slot');
      for (const [, name, value = ''] of tag.slice(9).matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
        slot.setAttribute(name!, value);
      }
      holdSlot(slot);
      noteSlot(slot);
      target.insertBefore(slot, target === parent ? node : null);
      parent.removeChild(node);
      target = slot;
    } else if (isSlotEnd(node) && target !== parent) {
      parent.removeChild(node);
      target = target.parentElement!;
    } else if (target !== parent) {
      moveNode(target, node, null);
    }
    node = next;
  }
}

/**
 * Begin a hydration pass with `root` (the container the user handed to
 * `hydrate`) as the top-level parent. All `adoptNext` calls until
 * `endHydration()` pop from this parent's children first.
 */
export function beginHydration(root: Node): void {
  for (const parent of (root as Element).querySelectorAll(`[${SLOTS_ATTRIBUTE}]`)) restoreSlots(parent);
  hydrating = true;
  stack.length = 0;
  stack.push({ parent: root, next: root.firstChild, end: null, listEnd: null, mayDiffer: false });
}

export function endHydration(): void {
  hydrating = false;
  stack.length = 0;
  adoptedNodes.clear();
  staticChildren.clear();
  foreignNodes.clear();
  const slots = slotsToUnwrap;
  slotsToUnwrap = [];
  // One in another slot is unwrapped with that.
  for (const slot of slots) {
    if (slot.parentNode && hidesSlots(slot.parentNode)) unwrapSlot(slot);
  }
}

/**
 * Whether `node` may have been built by hand, like `createIcon()` does. Such an
 * element can be made before its parent is, so it can't claim the server's copy.
 */
function isIcon(node: Node): boolean {
  return (node as Element).localName === 'svg';
}

/**
 * Pop the next child at the current cursor level. Returns `null` if the
 * cursor has run past the end of the current parent's children — callers
 * fall back to creating a fresh node, which happens whenever the client
 * tree renders more nodes than the server produced (e.g. dev-only
 * branches, or client-only effects).
 *
 * Claims element, text (including whitespace-only) and comment nodes;
 * other node types are skipped.
 *
 * `tag` is the lowercase tag of the element the caller is about to use. Text
 * and comments before that element belong to someone else, so they are stepped
 * over. So are icons built by hand (`createIcon()`), which never claim their
 * server `<svg>`. With `accepts`, so is every element it returns false for: the
 * client renders something else than the server did.
 */
export function adoptNext(tag?: string, accepts?: (node: Node) => boolean): Node | null {
  if (!hydrating || stack.length === 0) return null;
  const frame = stack[stack.length - 1]!;
  for (let node = nextIn(frame); node && node !== frame.end; node = node.nextSibling) {
    if (tag !== undefined && isListEnd(frame, node)) return null;
    if (isForeign(node)) continue;
    // Only adopt element / text / comment nodes the compiler actually
    // produces. DocumentType and friends never appear in compiled output.
    const t = node.nodeType;
    const claimable =
      tag === undefined
        ? t === 1 || t === 3 || t === 8
        : t === 1 && (accepts
          ? accepts(node)
          : tag === 'svg' || !isIcon(node));
    if (claimable) {
      frame.next = node.nextSibling;
      return node;
    }
  }
  return null;
}

/**
 * Push a new cursor frame so subsequent `adoptNext()` calls pull from
 * `parent`'s children. Callers must `popFrame()` once they finish
 * adopting the subtree.
 *
 * `start` lets callers skip past children that have already been
 * visited by ambient template navigation (e.g. `_insert` pushes a frame
 * starting at its marker so the adopted slot is the one at that position,
 * not the parent's first child). It is a child of `parent`, or a child
 * index; anything else starts at the first child.
 */
export function pushFrame(parent: Node, start: number | Node | null = 0, mayDiffer = false): void {
  let next: Node | null;
  if (typeof start === 'number') {
    next = start === 0 ? parent.firstChild : parent.childNodes[start] ?? null;
  } else {
    next = start && start.parentNode === parent ? start : parent.firstChild;
  }
  stack.push({ parent, next, end: null, listEnd: null, mayDiffer });
}

/** Like `pushFrame`, for a slot or children: the nodes from `next` up to `end`. */
export function pushRange(parent: Node, next: Node | null, end: Node | null): void {
  stack.push({ parent, next, end, listEnd: null, mayDiffer: true });
}

/**
 * Move the cursor to the children of a component in `parent`, which come before
 * the last `following` elements. Returns the nodes around them.
 */
export function enterChildren(parent: Node, following: number): { before: Node | null; end: Node | null } {
  const frame = stack[stack.length - 1]!;
  const next = frame.parent === parent ? nextIn(frame) : parent.firstChild;
  let end: Node | null = null;
  for (let node = parent.lastChild; next && following > 0 && node; node = node.previousSibling) {
    if (node.nodeType === 1 && !isForeign(node)) {
      end = node;
      following--;
    }
    if (node === next) break;
  }
  if (frame.parent === parent) frame.next = end;
  pushRange(parent, next, end);
  return { before: next ? next.previousSibling : parent.lastChild, end };
}

/** Whether the client may render another element here than the server did. */
export function mayDiffer(): boolean {
  return stack[stack.length - 1]?.mayDiffer ?? false;
}

/** The next node of the server in `frame`. */
function nextIn(frame: Frame): Node | null {
  let node = frame.next;
  while (node && node !== frame.end && isForeign(node)) node = node.nextSibling;
  return node === frame.end ? null : node;
}

export function popFrame(): void {
  stack.pop();
}

/**
 * Swap the server's `copy` for `node`, which a component built by hand (an
 * icon, for example). A bare `replaceChild` would leave the cursor on the
 * detached copy, and everything after it would be built a second time.
 */
export function replaceServerNode(node: Node, copy: Node): void {
  for (const frame of stack) {
    if (frame.next === copy) frame.next = copy.nextSibling;
  }
  copy.parentNode!.replaceChild(node, copy);
}

/** How many children the template of an adopted root has, if any. Emptied when hydration ends. */
const staticChildren = new Map<Node, number>();

export function setStaticChildren(root: Node, count: number): void {
  staticChildren.set(root, count);
}

/**
 * The last child of `parent` that its template has, for a slot without a marker.
 * Compiled code only leaves the marker out for an only child, so there is none.
 */
export function lastStaticChild(parent: Node): Node | null {
  const count = staticChildren.get(parent);
  return count === undefined ? null : parent.childNodes[count - 1] ?? null;
}

/**
 * Nodes in the page that the server did not render and no slot stands for, such
 * as what a `ref` added to its element. Emptied when hydration ends.
 */
const foreignNodes = new Set<Node>();

export function noteForeign(node: Node): void {
  foreignNodes.add(node);
}

export function isForeign(node: Node): boolean {
  return foreignNodes.has(node);
}

/** Take a node of the server that the client did not render out of the page. */
export function removeServerNode(node: Node): void {
  for (const frame of stack) {
    if (frame.next === node) frame.next = node.nextSibling;
    if (frame.end === node) frame.end = node.nextSibling;
  }
  node.parentNode!.removeChild(node);
}

/** Put `node` at the cursor, in front of the server's nodes that are left. */
export function insertAtCursor(node: Node): void {
  const frame = stack[stack.length - 1];
  if (!frame) return;
  const { parent, end } = frame;
  parent.insertBefore(node, nextIn(frame) ?? (end?.parentNode === parent ? end : null));
  noteSlot(node);
}

/** Comments that `show()`, `switchMatch()` and the like leave when they render nothing. */
const EMPTY_BRANCH = /^(?:(?:show|switch|dynamic|transition)(?::empty)?|empty)$/;

function isEmptyBranch(node: Node | null): boolean {
  return node?.nodeType === 8 && EMPTY_BRANCH.test((node as Comment).data);
}

/** Whether the server rendered nothing for the branch at the cursor. */
export function atEmptyBranch(): boolean {
  return isEmptyBranch(peekNext());
}

/** Whether `node` can be passed over in search of the element of a branch or component. */
function isPassedOver(node: Node): boolean {
  return node.nodeType !== 1 || isIcon(node);
}

function isListEnd(frame: Frame, node: Node): boolean {
  return node.nodeType === 8 && (node as Comment).data === frame.listEnd;
}

/**
 * Run `build`, which renders a branch. The server has one node for it, so it
 * cannot claim any after that, which belong to siblings.
 */
export function withinBranch<T>(build: () => T): T {
  const frame = stack[stack.length - 1]!;
  const { end } = frame;
  let node = nextIn(frame);
  if (!isEmptyBranch(node)) {
    while (node && node !== end && isPassedOver(node)) {
      node = isListEnd(frame, node) ? null : node.nextSibling;
    }
  }
  if (node && node !== end) frame.end = node.nextSibling ?? end;
  try {
    return build();
  } finally {
    frame.end = end;
  }
}

/** Put the root of a branch that differs from the server's in place of that. */
export function placeBranch(root: Node): void {
  const frame = stack[stack.length - 1]!;
  const copy = nextIn(frame);
  const isText = root.nodeType === 3 && !(root as Text).data;
  if (copy && !isText && (copy.nodeType !== 8 || isEmptyBranch(copy))) {
    copy.parentNode!.replaceChild(root, copy);
    noteSlot(root);
  } else {
    insertAtCursor(root);
  }
  frame.next = root.nextSibling;
}

/** Put the `marker` of a branch that renders nothing in place of the server's, or of its branch. */
export function placeEmptyBranch(marker: Comment): void {
  const frame = stack[stack.length - 1];
  if (!frame) return;
  // Nodes that a sibling left unclaimed may come first.
  let node = nextIn(frame);
  while (node && node !== frame.end && isPassedOver(node) && !isListEnd(frame, node)) {
    if (isEmptyBranch(node)) {
      frame.next = node;
      break;
    }
    node = node.nextSibling;
  }
  placeBranch(marker);
}

/** Run `build`, which renders the rows of a list whose marker is a comment with `name`. */
export function withinList<T>(name: string, build: () => T): T {
  const frame = stack[stack.length - 1];
  if (!frame) return build();
  const { listEnd } = frame;
  frame.listEnd = name;
  try {
    return build();
  } finally {
    frame.listEnd = listEnd;
  }
}

/**
 * Put the `marker` of a list in place of the server's, once its rows are there,
 * and remove the server's rows that are left. If it has no such list, the marker
 * goes to the cursor.
 */
export function placeListMarker(marker: Comment): void {
  const frame = stack[stack.length - 1];
  if (!frame) return;
  const first = nextIn(frame);
  let copy = first;
  while (copy && copy !== frame.end && !(copy.nodeType === 8 && (copy as Comment).data === marker.data)) {
    copy = copy.nextSibling;
  }
  if (!copy || copy === frame.end) {
    insertAtCursor(marker);
    return;
  }
  for (let node = first; node && node !== copy; ) {
    const next: Node | null = node.nextSibling;
    if (!isForeign(node)) removeServerNode(node);
    node = next;
  }
  copy.parentNode!.replaceChild(marker, copy);
  frame.next = marker.nextSibling;
}

/**
 * Nodes in the page that a rendered value stands for. While hydrating, a
 * fragment is returned without the children that were adopted in place, and
 * `each()` returns only its marker. Emptied when hydration ends.
 */
const adoptedNodes = new Map<Node, Node[]>();

export function setAdoptedNodes(value: Node, nodes: Node[]): void {
  adoptedNodes.set(value, nodes);
}

/** The nodes `value` stands for; a node nobody registered stands for itself. */
export function getAdoptedNodes(value: Node): Node[] {
  return adoptedNodes.get(value) ?? [value];
}

/**
 * Attribute the server puts on the root of an `ErrorBoundary` fallback. Without
 * it the boundary would hydrate its children first, and they would claim the
 * fallback's nodes and the siblings after it before they throw.
 */
const FALLBACK_ATTRIBUTE = 'data-mkt-fallback';

/** Server only: mark `root` as a fallback, in a `<mkt-slot>` if it is not an element. */
export function markFallback(root: Node): Node {
  let element = root as HTMLElement;
  if (root.nodeType !== 1) {
    element = document.createElement('mkt-slot');
    element.setAttribute('style', 'display:contents');
    element.appendChild(root);
  }
  element.setAttribute(FALLBACK_ATTRIBUTE, '');
  return element;
}

/**
 * Marks a node as the children of an `ErrorBoundary` that did not throw on the
 * server, so that a fallback can take its place if they throw while hydrating.
 * The server only writes it where the client could not tell the node from what
 * is around it: on a `<mkt-slot>`, which may also hold the boundary's siblings,
 * and on text (in a `<mkt-slot>`), comments and icons, which a sibling may have
 * left unclaimed. Any other element is the first one after the cursor.
 *
 * The value counts the boundaries the node belongs to, since one may be all
 * that another contains. The outer one runs first; each takes one off. A
 * comment has the mark in front of its data. Written by `@mikata/server`.
 */
const BOUNDARY_ATTRIBUTE = 'data-mkt-boundary';
const BOUNDARY_COMMENT = /^mkt-boundary:(\d+) /;

/**
 * On a `<mkt-slot>` that starts with another one: how many branches have the
 * outer slot as their root. A caller may enter a slot before it runs a branch,
 * and without the mark that branch could not tell whether it rendered the outer
 * slot, or the inner one next to its siblings. Counts down like the mark above.
 */
const BRANCH_ATTRIBUTE = 'data-mkt-branch';

/** Something that rendered a node as its root, until its scope ends. */
export interface RootOwner {
  kind: 'boundary' | 'branch';
  ended: boolean;
}

/** Shared by all rows of `each()`, so that a long list allocates nothing for them. */
const ROW: readonly RootOwner[] = [{ kind: 'branch', ended: false }];

function addOwners(root: Node, owners: readonly RootOwner[]): void {
  const node = root as { _owners?: readonly RootOwner[] | null };
  node._owners = node._owners ? [...node._owners, ...owners] : owners;
}

/**
 * Server only: note that the current scope's boundary or branch rendered `root`.
 * `@mikata/server` keeps the notes when another node takes the place of `root`,
 * and writes the marks from them.
 */
export function markRoot(root: Node, kind: RootOwner['kind']): void {
  const owner: RootOwner = { kind, ended: false };
  onCleanup(() => { owner.ended = true; });
  addOwners(root, [owner]);
}

/** Server only: like `markRoot`, for a row. It ends by being removed, so its scope needs no cleanup. */
export function markRow(root: Node): void {
  addOwners(root, ROW);
}

/** Whether the server marked `node` for a boundary that has not run yet. */
function hasBoundaryMark(node: Node): boolean {
  return node.nodeType === 8
    ? BOUNDARY_COMMENT.test((node as Comment).data)
    : node.nodeType === 1 && (node as Element).hasAttribute(BOUNDARY_ATTRIBUTE);
}

/** Take one boundary off the mark on `node`, and the mark itself after the last one. */
function takeBoundaryMark(node: Node): void {
  if (node.nodeType === 8) {
    const comment = node as Comment;
    comment.data = comment.data.replace(BOUNDARY_COMMENT, (_, count) =>
      count > 1 ? `mkt-boundary:${count - 1} ` : '');
    return;
  }
  countDown(node as Element, BOUNDARY_ATTRIBUTE);
}

function countDown(element: Element, attribute: string): void {
  const count = Number(element.getAttribute(attribute)) - 1;
  if (count > 0) element.setAttribute(attribute, String(count));
  else element.removeAttribute(attribute);
}

/** Take one branch off the mark on `slot`. Returns false if it has none. */
export function takeBranchMark(slot: Element): boolean {
  if (!slot.hasAttribute(BRANCH_ATTRIBUTE)) return false;
  countDown(slot, BRANCH_ATTRIBUTE);
  return true;
}

/** The slot that the caller has already entered, if there is one. */
export function enteredSlot(): Element | null {
  const parent = stack[stack.length - 1]?.parent as Element | undefined;
  return parent?.localName === 'mkt-slot' ? parent : null;
}

/**
 * The first node after the cursor that can be a boundary's. Like
 * `adoptNext(tag)`, steps over unmarked nodes that nobody claims.
 */
function nextBoundaryNode(): Node | null {
  const frame = stack[stack.length - 1]!;
  for (let node = nextIn(frame); node && node !== frame.end; node = node.nextSibling) {
    if (hasBoundaryMark(node)) return node;
    if (node.nodeType !== 1) continue;
    if ((node as Element).hasAttribute(FALLBACK_ATTRIBUTE)) return node;
    if (!isIcon(node)) return node;
  }
  return null;
}

/**
 * The server's fallback for the boundary at the cursor, or null if it rendered
 * the children. It is the frame's parent if the caller has already entered its
 * `<mkt-slot>`.
 */
export function findFallback(): Element | null {
  if (!hydrating || stack.length === 0) return null;
  const slot = enteredSlot();
  if (slot?.hasAttribute(FALLBACK_ATTRIBUTE)) return slot;
  // The slot is this boundary's, so a fallback in it belongs to an inner one.
  if (slot && hasBoundaryMark(slot)) return null;
  const node = nextBoundaryNode();
  return node?.nodeType === 1 && (node as Element).hasAttribute(FALLBACK_ATTRIBUTE)
    ? (node as Element)
    : null;
}

/** Where the server's children of a boundary are: between two siblings in `parent`. */
export interface BoundaryContent {
  parent: Node;
  before: Node | null;
  after: Node | null;
}

/**
 * Find the server's children of the boundary at the cursor, and move the cursor
 * there. Null outside hydration. Call it before the children are built: they
 * may claim, replace or add nodes, but the siblings stay.
 */
export function enterBoundary(): BoundaryContent | null {
  if (!hydrating || stack.length === 0) return null;
  const slot = enteredSlot();
  if (slot && hasBoundaryMark(slot)) {
    takeBoundaryMark(slot);
    return { parent: slot, before: null, after: null };
  }
  const frame = stack[stack.length - 1]!;
  const { parent } = frame;
  const node = nextBoundaryNode() ?? nextIn(frame);
  if (!node) return { parent, before: frame.end ? frame.end.previousSibling : parent.lastChild, after: frame.end };
  if (hasBoundaryMark(node)) takeBoundaryMark(node);
  frame.next = node;
  return { parent, before: node.previousSibling, after: node.nextSibling };
}

/** Put `root`, a boundary's fallback, in place of the children the server rendered. */
export function replaceBoundary(root: Node, { parent, before, after }: BoundaryContent): void {
  const frame = stack[stack.length - 1]!;
  // Children that differ from the server's may have replaced the next sibling.
  const end = after && after.parentNode !== parent ? frame.next : after;
  let node: Node | null = before ? before.nextSibling : parent.firstChild;
  while (node && node !== end) {
    const next: Node | null = node.nextSibling;
    parent.removeChild(node);
    node = next;
  }
  // Branches in the children may not have got as far as taking theirs off.
  (parent as Element).removeAttribute(BRANCH_ATTRIBUTE);
  parent.insertBefore(root, end);
  noteSlot(root);
  frame.next = end;
}

/** Move the cursor to the server's `fallback`, so that the client's adopts it. */
export function enterFallback(fallback: Element): void {
  fallback.removeAttribute(FALLBACK_ATTRIBUTE);
  const frame = stack[stack.length - 1]!;
  if (frame.parent !== fallback) frame.next = fallback;
}

/** Put `root`, the children that did not throw this time, in place of the server's `fallback`. */
export function replaceFallback(root: Node, fallback: Element): void {
  const frame = stack[stack.length - 1]!;
  if (frame.parent === fallback) {
    fallback.removeAttribute(FALLBACK_ATTRIBUTE);
    fallback.removeAttribute(BOUNDARY_ATTRIBUTE);
    fallback.removeAttribute(BRANCH_ATTRIBUTE);
    while (fallback.firstChild) fallback.removeChild(fallback.firstChild);
    fallback.appendChild(root);
    frame.next = null;
    return;
  }
  // Text, comments and icons are stepped over, so the fallback may belong to a
  // later boundary while this one's own node is among those before it.
  let copy: Node = fallback;
  for (let node = frame.next; node && node !== fallback; node = node.nextSibling) {
    if (node.isEqualNode(root)) {
      copy = node;
      break;
    }
  }
  frame.next = copy.nextSibling;
  copy.parentNode!.replaceChild(root, copy);
  noteSlot(root);
}

/** Roots built by `buildDetached` during hydration that have no place yet. */
const detachedRoots = new WeakSet<Node>();

/**
 * Build a node, or an array of them, away from the cursor. JSX in a component
 * prop runs before the component does, so the cursor is not at the prop's nodes
 * yet, and how often and in what order the component reads the prop is unknown.
 * The nodes are built fresh, and take the place of the server's copy where they
 * are inserted.
 */
export function buildDetached<T>(build: () => T): T {
  if (!hydrating) return build();
  const value = withoutHydration(build);
  for (const node of Array.isArray(value) ? value : [value]) {
    if (node !== null && typeof node === 'object') detachedRoots.add(node);
  }
  return value;
}

/** Whether `value` came from `buildDetached` and is still without a place. */
export function isDetachedRoot(value: unknown): value is Node {
  return (
    hydrating && typeof value === 'object' && value !== null &&
    detachedRoots.has(value as Node) && !(value as Node).parentNode
  );
}

/** Whether the server's `copy` is what `node` was rendered as. */
function isCopyOf(copy: Node, node: Node): boolean {
  return (
    copy.nodeName === node.nodeName &&
    (node.nodeType !== 8 || (copy as Comment).data === (node as Comment).data)
  );
}

/**
 * Put a detached root at the cursor, in place of the server's copy. A fragment
 * is replaced by its children, which are returned. Nodes the server did not
 * render are inserted at the cursor.
 */
export function placeDetached(root: Node): Node[] {
  detachedRoots.delete(root);
  const nodes = root.nodeType === 11 ? [...root.childNodes] : [root];
  for (const node of nodes) {
    const copy = peekNext();
    if (copy && isCopyOf(copy, node)) {
      adoptNext();
      copy.parentNode!.replaceChild(node, copy);
    } else {
      insertAtCursor(node);
    }
    noteSlot(node);
  }
  if (root.nodeType === 11) setAdoptedNodes(root, nodes);
  return nodes;
}

/**
 * Claim the server's copy of `text` at the cursor. The browser parses adjacent
 * text as one node, so the rest of it is split off for whatever comes next.
 */
export function claimText(text: string): Text | null {
  const copy = peekNext() as Text | null;
  if (!text || copy?.nodeType !== 3 || !copy.data.startsWith(text)) return null;
  if (copy.data.length > text.length) copy.splitText(text.length);
  adoptNext();
  return copy;
}

/**
 * Put a node that was built without claiming the server's copy in its place:
 * text, the comment of an empty component, an icon built by hand. Without this
 * the cursor would still be at the copy when the next sibling hydrates.
 */
export function placeUnclaimed(node: Node): void {
  if (!hydrating || node.parentNode) return;
  let copy: Node | null = null;
  if (node.nodeType === 3) {
    copy = claimText((node as Text).data);
  } else if (node.nodeType === 8 || isIcon(node)) {
    const next = peekNext();
    if (next && isCopyOf(next, node)) copy = adoptNext();
  }
  copy?.parentNode!.replaceChild(node, copy);
}

/**
 * Parent node of the active cursor frame, or null outside hydration.
 * Lets control-flow helpers detect that their branch is being adopted
 * inside a wrapper the caller already framed (e.g. `_insert` navigating
 * to a server-emitted `<mkt-slot>`).
 */
export function currentFrameParent(): Node | null {
  if (!hydrating || stack.length === 0) return null;
  return stack[stack.length - 1]!.parent;
}

/**
 * The next node `adoptNext()` would claim, without advancing the cursor.
 * Used to check whether the server wrapped a branch in `<mkt-slot>`.
 */
export function peekNext(): Node | null {
  if (!hydrating || stack.length === 0) return null;
  const frame = stack[stack.length - 1]!;
  let node = nextIn(frame);
  while (node && node !== frame.end) {
    const t = node.nodeType;
    if (t === 1 || t === 3 || t === 8) return node;
    node = node.nextSibling;
  }
  return null;
}

/**
 * Run `fn` with adoption switched off, so any nodes it builds are fresh
 * instead of claimed from the server DOM. Used for content the server
 * did not render (e.g. a Suspense fallback shown on the client while the
 * server already emitted the resolved children).
 */
export function withoutHydration<T>(fn: () => T): T {
  const prev = hydrating;
  hydrating = false;
  try {
    return fn();
  } finally {
    hydrating = prev;
  }
}
