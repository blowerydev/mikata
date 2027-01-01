/**
 * Keeps track of rendered nodes that something swaps, moves or removes later.
 *
 * Nothing wraps a branch or a component, so one node can be the root of several
 * at once: in `show(on, () => <ErrorBoundary>...</ErrorBoundary>)` both keep the
 * boundary's child. Each has a holder. When the boundary puts its fallback
 * there, `setHeldNode` gives the new node to the holders around it as well.
 *
 * The root can also be the marker of a list. The list adds its rows in front of
 * it, where nothing around the list knows of them, so a marker stands for its
 * content too (`setContent`). Place, replace and remove a held node only with
 * the functions here.
 *
 * They also take the `<mkt-slot>` off a branch with several roots where it would
 * hide them (`hidesSlots`), since whatever makes a branch does not know where it
 * will go. The branch then has a marker as its root, like a list does.
 */

import { getCurrentScope, type Scope } from '@mikata/reactivity';

export interface NodeHolder {
  node: Node;
  /** Where it lives. Once disposed, the holder no longer counts. */
  scope: Scope | null;
  /** Set when it ends before its scope, or has none. */
  ended?: boolean;
  /** The next holder around this one. Only valid while both have the same node. */
  outer: NodeHolder | null;
  /** The node that `show()` or the like returned, which the app may keep in a variable. */
  returned?: Node;
  /** Counts up with every return: what is around something returns after it. */
  returnOrder?: number;
}

/** On a node: its innermost holder, from which `outer` leads to the others. */
const HOLDER_KEY = '__mikata_holder';

type HeldNode = Node & { [HOLDER_KEY]?: NodeHolder };

/** Whether anything holds `node`, or did before. */
export function isHeld(node: Node): boolean {
  return (node as HeldNode)[HOLDER_KEY] !== undefined;
}

/** The outermost holder of `node`. Drops disposed ones on the way. */
function outermostHolder(node: HeldNode): NodeHolder | null {
  let last: NodeHolder | null = null;
  let holder = node[HOLDER_KEY] ?? null;
  while (holder && holder.node === node) {
    if (!holder.ended && !holder.scope?.disposed) {
      if (last) last.outer = holder;
      else node[HOLDER_KEY] = holder;
      last = holder;
    }
    holder = holder.outer;
  }
  // What it led to has another node by now, or has ended.
  if (last) last.outer = null;
  return last;
}

/**
 * Keep `holder.node` up to date when something inside it swaps its root. For a
 * node that nothing outside can hold too, like a row next to its list's marker:
 * unless the node is held already, this only reads one property.
 */
export function followNode<T extends NodeHolder>(holder: T): T {
  if (isHeld(holder.node)) {
    const inner = outermostHolder(holder.node);
    if (inner) inner.outer = holder;
  }
  return holder;
}

/** Like `followNode`, for a node that whatever is around it may hold as well. */
export function holdNode<T extends NodeHolder>(holder: T): T {
  const node = holder.node as HeldNode;
  const inner = outermostHolder(node);
  if (inner) inner.outer = holder;
  else node[HOLDER_KEY] = holder;
  return holder;
}

/** Note that `next` has taken the place of `holder.node`, also for the holders around it. */
export function setHeldNode(holder: NodeHolder, next: Node): void {
  const old = holder.node as HeldNode;
  if (old === next) return;
  // Whatever is inside `holder` keeps the old node.
  if (old[HOLDER_KEY] === holder) old[HOLDER_KEY] = undefined;
  const inner = outermostHolder(next);
  let last = holder;
  for (let h: NodeHolder | null = holder; h && h.node === old; h = h.outer) {
    if (h.returned === old) noteStandIn(old, h);
    h.node = next;
    last = h;
  }
  // One that did not hold the old node may hold the new one, and lead back here.
  last.outer = null;
  if (inner) inner.outer = holder;
  else (next as HeldNode)[HOLDER_KEY] = holder;
}

/** What apps were rendered into. Also counts as the page when it is not in the document. */
const containers = new WeakSet<Node>();

export function noteContainer(container: Node): void {
  containers.add(container);
}

function isMounted(node: Node): boolean {
  if (node.isConnected) return true;
  for (let n: Node | null = node; n; n = n.parentNode) if (containers.has(n)) return true;
  return false;
}

interface StandIn { holder: NodeHolder; next: StandIn | null }

/** On a node that was returned for a holder and replaced since: those holders, outermost first. */
const STAND_IN_KEY = '__mikata_stand_in';

type ReturnedNode = Node & { [STAND_IN_KEY]?: StandIn | null };

function noteStandIn(node: ReturnedNode, holder: NodeHolder): void {
  let before: StandIn | null = null;
  let next = node[STAND_IN_KEY] ?? null;
  while (next && next.holder.returnOrder! > holder.returnOrder!) {
    before = next;
    next = next.next;
  }
  if (next?.holder === holder) return;
  const standIn = { holder, next };
  if (before) before.next = standIn;
  else node[STAND_IN_KEY] = standIn;
}

let returns = 0;

/** What `show()` and the like return. If the app keeps it, `currentNode` finds what took its place. */
export function _heldRoot(holder: NodeHolder): Node {
  holder.returnOrder = ++returns;
  return (holder.returned = holder.node);
}

/**
 * The node to show for one that the app gave us. After `const s = show(...)`, `s`
 * is the first branch, also once another one has replaced it out of the page.
 * `self` is what shows it: a branch that returns `s` again means the `show()` in
 * it, not itself.
 */
export function currentNode(node: Node, self: NodeHolder | null = null): Node {
  const all = (node as ReturnedNode)[STAND_IN_KEY];
  if (!all) return node;
  let first: StandIn | null = all;
  for (let s: StandIn | null = all; s; s = s.next) if (s.holder === self) first = s.next;
  for (let s = first; s; s = s.next) {
    const { node: now, scope, ended } = s.holder;
    if (now === node || ended || scope?.disposed) continue;
    // In the page already, so what the app shows here is the branch itself.
    if (!isMounted(now)) return now;
  }
  return node;
}

/** Give everything that holds `node`, a fragment, the root that was made from it. */
export function moveHolders(node: Node, root: Node): void {
  const innermost = (node as HeldNode)[HOLDER_KEY];
  if (innermost) setHeldNode(innermost, root);
}

/** The current scope, for a holder. One that has nothing to clean up is dropped instead of disposed. */
function holderScope(): Scope | null {
  const scope = getCurrentScope();
  scope?.addCleanup(() => {});
  return scope;
}

/** Keep `nodes` up to date when something in one of them swaps its root, while `scope` lives. */
export function followNodes(nodes: Node[], scope = holderScope): Node[] {
  for (let i = 0; i < nodes.length; i++) {
    if (!isHeld(nodes[i]!)) continue;
    const holder: NodeHolder = {
      get node() { return nodes[i]!; },
      set node(node) { nodes[i] = node; },
      scope: scope(),
      outer: null,
    };
    followNode(holder);
  }
  return nodes;
}

/** On a marker comment: returns the nodes in front of it that belong to it, or one of them. */
const CONTENT_KEY = '__mikata_content';

type Content = (onlyFirst?: boolean) => Node[];
type Marker = Node & { [CONTENT_KEY]?: Content };

/** Let `marker` stand for `content` too: its nodes in the page, in order, or at least the first. */
export function setContent(marker: Node, content: Content): void {
  (marker as Marker)[CONTENT_KEY] = content;
}

const NO_CONTENT: Node[] = [];

/** Every node in front of `node` that belongs to it. A row may be a marker as well. */
function contentOf(node: Node): Node[] {
  const content = (node as Marker)[CONTENT_KEY];
  return content ? content().flatMap((child) => [...contentOf(child), child]) : NO_CONTENT;
}

/** The first node that belongs to `node`, for placing something in front of it. */
export function firstNodeOf(node: Node): Node {
  const first = (node as Marker)[CONTENT_KEY]?.(true)[0];
  return first ? firstNodeOf(first) : node;
}

/** On a `<mkt-slot>`: whether it is one, or the marker that took its place when it was unwrapped. */
const SLOT_KEY = '__mikata_slot';

type Slot = Node & { [SLOT_KEY]?: true | Node };

/**
 * Note that `node` is a `<mkt-slot>`. Every node that is placed is checked for
 * it, and a property is faster to read than its tag.
 */
export function noteIsSlot(node: Node): void {
  (node as Slot)[SLOT_KEY] = true;
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

const HIDES_SLOTS = new Set([
  'select', 'optgroup', 'option', 'title', 'textarea', 'style', 'script',
  'picture', 'audio', 'video', 'object', 'details', 'fieldset', 'head',
]);

/**
 * Whether `parent` ignores what is in a `<mkt-slot>`: `<select>` and `<picture>`
 * only look at their own children, `<title>` and the like only use their own
 * text, and SVG does not draw what an unknown element contains.
 */
export function hidesSlots(parent: Node): boolean {
  const { localName, namespaceURI } = parent as Element;
  return (
    HIDES_SLOTS.has(localName) ||
    (namespaceURI === SVG_NAMESPACE && localName !== 'foreignObject')
  );
}

/**
 * Make sure that whatever keeps `slot`, the root of a branch, is told when
 * `unwrapSlot` replaces it. A row's entry only follows nodes that are held.
 */
export function holdSlot(slot: Node): void {
  if (!isHeld(slot)) holdNode({ node: slot, scope: holderScope(), outer: null });
}

/** Put a marker that stands for the nodes in `slot` in its place, and them in front of it. */
export function unwrapSlot(slot: Node): Node {
  const marker = document.createComment('branch');
  const parent = slot.parentNode;
  const children = [...slot.childNodes];
  // Rows come and go with the marker of their list.
  const rows = new Set(children.flatMap(contentOf));
  const scope = (slot as HeldNode)[HOLDER_KEY]?.scope ?? null;
  const nodes = followNodes(children.filter((child) => !rows.has(child)), () => scope);
  for (const child of children) {
    if (parent) parent.insertBefore(child, slot);
    else slot.removeChild(child);
    if ((child as Slot)[SLOT_KEY] === true) unwrapSlot(child);
  }
  parent?.replaceChild(marker, slot);
  setContent(marker, () => nodes);
  moveHolders(slot, marker);
  (slot as Slot)[SLOT_KEY] = marker;
  return marker;
}

/** Unwrap the slots in `node` if it is about to go where they hide their content. */
function fitInto(parent: Node, node: Node): Node {
  const slot = (node as Slot)[SLOT_KEY];
  if (slot && slot !== true) {
    // The app kept the node in a variable, and shows it again.
    moveHolders(node, slot);
    return fitInto(parent, slot);
  }
  const content = (node as Marker)[CONTENT_KEY];
  // Most nodes are not, and those are all that lists move.
  if (!slot && !content && node.nodeType !== 11) return node;
  if (!hidesSlots(parent)) return node;
  if (slot) return unwrapSlot(node);
  for (const child of content ? content() : [...node.childNodes]) fitInto(parent, child);
  return node;
}

/** Insert or move `node` and its content. Returns the node that is now in the page for it. */
export function placeNode(parent: Node, node: Node, before: Node | null): Node {
  const root = fitInto(parent, node);
  for (const child of contentOf(root)) parent.insertBefore(child, before);
  return parent.insertBefore(root, before);
}

/** Take `node` and its content out of the page. */
export function removeNode(node: Node): void {
  for (const child of contentOf(node)) child.parentNode?.removeChild(child);
  node.parentNode?.removeChild(node);
}

/**
 * Put `next` and its content in place of `node` and its content, if that is in
 * the page. Returns the root of `next`, like `placeNode`.
 */
export function replaceNode(node: Node, next: Node): Node {
  const parent = node.parentNode;
  if (!parent) return next;
  const root = fitInto(parent, next);
  for (const child of contentOf(node)) child.parentNode?.removeChild(child);
  parent.replaceChild(root, node);
  for (const child of contentOf(root)) parent.insertBefore(child, root);
  return root;
}

/**
 * Where a list adds its content. A marker that is out of the page for now, like
 * the children of a pending `Suspense`, collects it in a fragment.
 */
export function parentOfMarker(marker: Node): Node {
  if (!marker.parentNode) placeNode(document.createDocumentFragment(), marker, null);
  return marker.parentNode!;
}

/** Hold the root of something that swaps it with `_swapNode`. `scope` is where it lives. */
export function _holdNode(node: Node, scope: Scope | null): NodeHolder {
  return holdNode({ node, scope, outer: null });
}

/** Put `next` in place of the held node, in the page if it is there. */
export function _swapNode(holder: NodeHolder, next: Node): void {
  const old = holder.node;
  const now = currentNode(next, holder);
  if (old === now) return;
  setHeldNode(holder, replaceNode(old, now));
}
