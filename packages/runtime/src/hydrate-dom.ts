/**
 * Hydration of what compiled code, components and control flow build: the
 * counterparts of the functions in `dom.ts` and `control-flow.ts`, which use the
 * server's nodes. Installed by `hydrate()`.
 */

import {
  adoptNext,
  atEmptyBranch,
  claimText,
  currentFrameParent,
  enterChildren,
  enteredSlot,
  getAdoptedNodes,
  insertAtCursor,
  isDetachedRoot,
  isForeign,
  lastStaticChild,
  mayDiffer,
  moveNode,
  noteForeign,
  noteSlot,
  peekNext,
  placeBranch,
  placeDetached,
  placeEmptyBranch,
  placeListMarker,
  placeUnclaimed,
  popFrame,
  pushFrame,
  pushRange,
  noteRepair,
  removeServerNode,
  replaceServerNode,
  setAdoptedNodes,
  takeBranchMark,
  withinBranch,
  withinList,
} from './adopt';
import {
  EMPTY_SLOT,
  createSlot,
  isEmpty,
  isMktSlot,
  placeAll,
  resolveNodes,
  unpackFragments,
  withoutSetupParent,
  _placed,
  type SlotState,
} from './dom';
import { withoutHydration } from './hydration';
import { followNodes, holdSlot, moveHolders, placeNode, type NodeHolder } from './replaced-nodes';
import { _svgAttributeName } from './svg-names';

const DOCUMENT_FRAGMENT = 11;

/** What the cursor landed on, for the error of `claimElement`: the id and class help to find it. */
function describeAdoptedNode(node: Node): string {
  if (node.nodeType === 3) return 'a text node';
  if (node.nodeType === 8) return 'a comment node';
  if (node.nodeType !== 1) return `a node (type ${node.nodeType})`;
  const el = node as Element;
  const tag = el.tagName?.toLowerCase() ?? 'unknown';
  const id = el.id ? `#${el.id}` : '';
  const cls =
    typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).join('.')
      : '';
  return `<${tag}${id}${cls}>`;
}

/** By convention the name of the component whose root `el` is, as in `mkt-card`. */
function firstClass(el: HTMLElement): string {
  return el.className.trim().split(/\s/, 1)[0]!;
}

/** Thrown when a component adopted elements that the server rendered for another one. */
class HydrationMismatch extends Error {}

/** How many components that can be created again are being created. */
let rebuilders = 0;

/**
 * Run `create`, which creates a component. Its root may adopt that of another
 * component with the same tag, if the server rendered that in this slot. When
 * this shows, `create` runs again, without the server's elements.
 */
export function rebuildOnMismatch<T>(create: () => T, name: string): T {
  if (!mayDiffer()) return create();
  rebuilders++;
  try {
    return create();
  } catch (err) {
    if (!(err instanceof HydrationMismatch)) throw err;
    if (__DEV__) {
      console.warn(
        `[mikata] <${name}> does not match the server's HTML, so it is rendered again: ${err.message}. ` +
        `Either the data differs between the server and the client, or a component was called ` +
        `outside its place in JSX (\`const x = Button(props)\` instead of \`<Button />\`).`,
      );
    }
  } finally {
    rebuilders--;
  }
  return withoutSetupParent(() => withoutHydration(create));
}

/**
 * Take a dynamic slot's nodes out of the `<mkt-slot>` the server put around them.
 * Only hydration needs it: compiled code finds slots by position, so the server
 * keeps one node for each. Left in the page, it would get between an element and
 * the children that CSS (`ul > li`) or the browser (`<picture>`) looks for.
 */
function leaveSlot(parent: Element, slot: Element): void {
  while (slot.firstChild) moveNode(parent, slot.firstChild, slot);
  parent.removeChild(slot);
}

/**
 * Whether the server has nothing for the slot at `marker`. A template's own
 * comment is only there while hydrating if the server did not have its root.
 */
function isEmptySlot(marker: Node | undefined): boolean {
  if (marker?.nodeType !== 8) return false;
  const { data } = marker as Comment;
  return data === EMPTY_SLOT || data === '';
}

/** What the server rendered for a slot: the nodes between two siblings in `parent`. */
interface ServerSlot { before: Node | null; end: Node | null }

/**
 * Find the server's nodes for the slot at `marker` in `parent`, and move the
 * cursor there. A slot is one node, `marker`, unless it is the last one: then
 * everything from there on is its own. Without a marker that is all of `parent`
 * but the children of its template.
 */
function enterSlot(parent: Node, marker: Node | null | undefined, isLast: boolean): ServerSlot {
  // The marker is null if the server has fewer nodes than the template.
  const before = marker === undefined ? lastStaticChild(parent) : (marker ?? parent).previousSibling;
  const slot: ServerSlot = marker === null
    ? { before: parent.lastChild, end: null }
    : { before, end: isLast ? null : marker?.nextSibling ?? null };
  if (isMktSlot(marker)) pushFrame(marker!, 0, true);
  else pushRange(parent, slot.before ? slot.before.nextSibling : parent.firstChild, slot.end);
  return slot;
}

/** Add the nodes in the page that `node` stands for to `all`, with the rows of the lists in it. */
function addAdopted(node: Node, all: Node[]): void {
  for (const child of getAdoptedNodes(node)) {
    if (child !== node) addAdopted(child, all);
    else if (node.nodeType === 11 && node.firstChild) all.push(...node.childNodes);
    else all.push(node);
  }
}

/**
 * While hydrating: make `nodes`, all that a slot or branch rendered, the only
 * nodes of `host` between `before` and `end`. Most are there already. What the
 * server rendered besides them is removed, and what it did not is put in place.
 * The browser parses adjacent text as one node, so that is split.
 */
export function settle(host: Node, nodes: Node[], before: Node | null, end: Node | null): void {
  const all: Node[] = [];
  for (const node of nodes) addAdopted(node, all);
  // `host` is the root of a branch in here, which has settled it. Or nobody
  // registered the nodes a fragment had, and they may be in the page.
  if (all.some((node) => node === host || node.nodeType === 11)) return;

  let next = before ? before.nextSibling : host.firstChild;
  let i = 0;
  while (next !== end && next === all[i]) {
    next = next!.nextSibling;
    i++;
  }
  if (next === end && i === all.length) return;

  const own = new Set(all);
  /** Go to the next node that is in `nodes`, or to text of the server if `keepText`. */
  const drop = (keepText: boolean): void => {
    while (next && next !== end && !own.has(next)) {
      const node = next;
      if (!isForeign(node)) {
        if (keepText && node.nodeType === 3) return;
        next = node.nextSibling;
        removeServerNode(node);
      } else {
        next = node.nextSibling;
      }
    }
  };
  for (; i < all.length; i++) {
    const node = all[i]!;
    if (node.parentNode === host) {
      drop(false);
      if (next === node) next = node.nextSibling;
      else host.insertBefore(node, next);
      continue;
    }
    const data = node.nodeType === 3 ? (node as Text).data : '';
    if (data) drop(true);
    if (data && next && next !== end && next.nodeType === 3 && !own.has(next)) {
      // Text that differs from the server's takes the place of all of it.
      const copy = next as Text;
      const rest = copy.data.length > data.length && copy.data.startsWith(data);
      next = rest ? copy.splitText(data.length) : copy.nextSibling;
      if (__DEV__) noteRepair();
      replaceServerNode(node, copy);
    } else {
      if (__DEV__) noteRepair();
      host.insertBefore(node, next);
      noteSlot(node);
    }
  }
  drop(false);
}

const NO_SIBLINGS: ServerSlot = { before: null, end: null };

/** The server's text for a slot, if that is all there is. */
function onlyText(host: Node, { before, end }: ServerSlot): Text | null {
  const node = before ? before.nextSibling : host.firstChild;
  return node && node !== end && node.nodeType === 3 && node.nextSibling === end ? (node as Text) : null;
}

/** Set each attribute, or remove it if there is only a name. */
export function applyAttributes(el: Element, changes: Map<string, Attr | null>): void {
  for (const [name, attribute] of changes) {
    if (attribute) el.setAttributeNS(attribute.namespaceURI, name, attribute.value);
    else el.removeAttribute(name);
  }
}

/** Changes to the attributes of elements that hydration adopted, for `_spread`. */
const leftToSpread = new WeakMap<Element, Map<string, Attr | null>>();

/** Let `_spread` make those `changes` to `el` that are not up to its props. */
export function leaveToSpread(el: Element, changes: Map<string, Attr | null>): void {
  leftToSpread.set(el, changes);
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

/** A branch may return a node from a prop, which has not taken its place yet. */
export function placeResult(result: Node): Node {
  if (isDetachedRoot(result)) placeDetached(result);
  return result;
}

/** Whether `node` is in the page, and not just in a fragment that was built for it. */
function isPlaced({ parentNode }: Node): boolean {
  return !!parentNode && parentNode.nodeType !== DOCUMENT_FRAGMENT;
}

/**
 * The hydration counterpart of `toSingleRoot`: the node in the page that a
 * branch's `result` was rendered as on the server. If the server rendered
 * something else, `result` takes its place.
 */
function adoptedRoot(result: Node, isRow: boolean): Node {
  // The common case: an element stands for itself, and claimed the server's.
  if (result.nodeType === 1 && isPlaced(result)) return result;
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
  if (isPlaced(root)) return root;
  if (root.nodeType === 8) {
    anchorHydratedMarker(root as Comment);
    return root;
  }
  const text = root.nodeType === 3 ? claimText((root as Text).data) : null;
  if (!text) placeBranch(root);
  return text ?? root;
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
  insertAtCursor(marker);
}

/** Hydrate a list: `adopt` claims the server's rows and returns them; `marker` goes after them. */
export function adoptList(marker: Comment, adopt: () => NodeHolder[]): void {
  const rows = withinList(marker.data, adopt);
  placeListMarker(marker);
  setAdoptedNodes(marker, [...rows.map((row) => row.node), marker]);
}

/** Claim the server's element for an `adoptElement(tag)`. Returns undefined if it has none. */
export function claimElement(tag: string): HTMLElement | undefined {
  const name = tag.toLowerCase();
  // Another tag in a slot or children is for a sibling, or for nobody.
  const adopted = adoptNext(name, mayDiffer() ? (node) => (node as Element).localName === name : undefined);
  if (!adopted) return undefined;
  if (adopted.nodeType === 1 && (adopted as Element).tagName.toUpperCase() === tag.toUpperCase()) {
    return adopted as HTMLElement;
  }
  if (rebuilders) {
    throw new HydrationMismatch(
      __DEV__ ? `expected <${tag}>, but the server rendered ${describeAdoptedNode(adopted)}` : '',
    );
  }
  if (__DEV__) {
    throw new Error(
      `[mikata] adoptElement("${tag}") mismatch: hydration cursor ` +
        `pointed at ${describeAdoptedNode(adopted)}, but this component ` +
        `expected <${tag}>. This usually means a component factory was ` +
        `invoked outside its JSX slot (e.g. \`const x = Button(props)\` ` +
        `at module/function top level instead of \`<Button />\` or ` +
        `\`{() => Button(props)}\` inside JSX), so the wrong SSR node ` +
        `was consumed and every later adopt is desynced. Less commonly, ` +
        `the client tree genuinely diverged from the server output at ` +
        `this slot.`,
    );
  }
  return undefined;
}

/** The class the server gave `el`, if that is the root of what may be another component. */
export function rootClass(el: HTMLElement): string | undefined {
  return rebuilders && mayDiffer() ? firstClass(el) : undefined;
}

/** Make sure that the component gave `el` the class that the server did, `expected`. */
export function checkRootClass(el: HTMLElement, tag: string, expected: string): void {
  if (firstClass(el) === expected) return;
  throw new HydrationMismatch(
    __DEV__ ? `the server rendered <${tag}> with class "${expected}", not "${firstClass(el)}"` : '',
  );
}

/** See `_placed`. */
export function placeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(_placed);
  if (typeof value === 'string' || typeof value === 'number') {
    return claimText(String(value)) ?? value;
  }
  for (const node of placeAll(value)) placeUnclaimed(node);
  return value;
}

/** Place detached nodes at the cursor. Returns what `nodes` stand for. */
export function placeNodes(nodes: Node[]): Node[] {
  return nodes.flatMap((node) => (isDetachedRoot(node) ? placeDetached(node) : node));
}

/** Put what a `_child` rendered at the cursor, with its `marker` after it. Returns its nodes. */
export function placeChild(value: unknown, marker: Comment): Node[] {
  const placed = placeAll(value);
  const nodes = unpackAdopted(placed);
  for (const node of nodes) if (!node.parentNode) insertAtCursor(node);
  placeListMarker(marker);
  setAdoptedNodes(marker, [...placed, marker]);
  return nodes;
}

/** Like `unpackFragments`, for fragments whose children are in the page already. */
export function unpackAdopted(nodes: Node[]): Node[] {
  return unpackFragments(nodes, getAdoptedNodes);
}

/** See `_hydrateChildren`. */
export function hydrateChildren(parent: Node, read: () => unknown, following: number): void {
  const { before, end } = enterChildren(parent, following);
  try {
    settle(parent, placeAll(read()), before, end);
  } finally {
    popFrame();
  }
}

/** See `_ref`. */
export function hydrateRef<T extends Element>(el: T, ref: (el: T) => void): void {
  const before = new Set<Node>(el.childNodes);
  ref(el);
  for (const child of el.childNodes) if (!before.has(child)) noteForeign(child);
}

/**
 * Put what `render` returns in front of `marker`, where the server had nothing.
 * It may be a fragment that was made before, with its nodes in the page already.
 */
function placeFresh(parent: Node, render: () => unknown, marker: Node): Node[] {
  const nodes = unpackFragments(resolveNodes(withoutHydration(render)), (fragment) => {
    const adopted = getAdoptedNodes(fragment);
    return adopted[0] === fragment ? [...fragment.childNodes] : adopted;
  });
  if (__DEV__ && nodes.length) noteRepair();
  for (const node of [...nodes]) placeNode(parent, node, marker);
  return nodes;
}

/** The first run of a dynamic `_insert`. Notes in `state` what the next one has to know. */
export function hydrateInsert(
  parent: HTMLElement,
  read: () => unknown,
  marker: Node | undefined,
  isLast: boolean,
  state: SlotState,
): void {
  if (isEmptySlot(marker)) {
    // Nothing to adopt. Usually the client renders nothing here either;
    // if it does render something, build it fresh.
    state.nodes = followNodes(placeFresh(parent, read, marker!));
    return;
  }

  // The marker is often the server's content, which a later run removes. So
  // that one goes by the first sibling after the content, not by the marker.
  // The server may have wrapped this slot in a `<mkt-slot>`. Then the cursor
  // goes in there, and otherwise to the slot's part of `parent`.
  let slot = isMktSlot(marker) ? (marker as HTMLElement) : null;
  const server = enterSlot(parent, marker, isLast);
  try {
    const value = read();

    // Primitive text fast path: adopt the server's text
    // node in place without allocating and discarding a detached Text.
    if ((typeof value === 'string' && value) || typeof value === 'number') {
      const existing = onlyText(slot ?? parent, slot ? NO_SIBLINGS : server);
      const text = String(value);
      if (existing) {
        if (existing.data !== text) existing.data = text;
        state.nodes = [existing];
        state.anchor = slot ? undefined : existing.nextSibling ?? undefined;
        state.needsAnchor = !slot && marker !== undefined;
        return;
      }
    }

    const newNodes = placeAll(value);
    const unpacked = unpackAdopted(newNodes);
    // A fragment is still here if nobody registered the nodes it had, so
    // those may be in the page.
    if (unpacked.every((node) => node.nodeType !== DOCUMENT_FRAGMENT && isEmpty(node))) {
      // Go on like after a client render, also if the server had something.
      const anchor = marker === undefined ? [] : [document.createComment('')];
      settle(parent, [...unpacked, ...anchor], server.before, server.end);
      state.anchor = anchor[0];
      slot = null;
      state.nodes = unpacked;
      return;
    }
    // The slot we entered is the root of a branch, which may swap it.
    if (slot && (slot.parentNode !== parent || unpacked.includes(slot))) slot = null;
    const host = slot ?? parent;
    const { before, end } = slot ? NO_SIBLINGS : server;
    if (newNodes.length === 1 && newNodes[0]!.nodeType === 3 && !newNodes[0]!.parentNode) {
      const existing = onlyText(host, { before, end });
      if (existing) {
        existing.data = (newNodes[0] as Text).data;
        newNodes[0] = existing;
      }
    }
    settle(host, newNodes, before, end);
    state.nodes = followNodes(unpackAdopted(newNodes));
    if (!slot) {
      state.needsAnchor = marker !== undefined;
      state.anchor = state.nodes[state.nodes.length - 1]?.nextSibling ?? undefined;
    }
  } finally {
    popFrame();
    if (slot) {
      state.anchor = slot.nextSibling ?? undefined;
      state.needsAnchor = true;
      leaveSlot(parent, slot);
    }
  }
}

/** See `_insertNode`. */
export function hydrateNode(
  parent: HTMLElement,
  render: () => unknown,
  marker: Node | undefined,
  isLast: boolean,
): void {
  if (isEmptySlot(marker)) {
    placeFresh(parent, render, marker!);
    return;
  }
  let slot = isMktSlot(marker) ? (marker as HTMLElement) : null;
  const server = enterSlot(parent, marker, isLast);
  try {
    const nodes = placeAll(render());
    // It may be the root of a branch in the component, which may swap it.
    if (slot && (slot.parentNode !== parent || unpackAdopted(nodes).includes(slot))) slot = null;
    const { before, end } = slot ? NO_SIBLINGS : server;
    settle(slot ?? parent, nodes, before, end);
  } finally {
    popFrame();
  }
  // Only the server needs it.
  if (slot) leaveSlot(parent, slot);
}

/**
 * See `_createFragment`. Children that were adopted are in the page, and adding
 * them to `frag` would take them out. What inserts it only looks at the nodes
 * that it stands for.
 */
export function hydrateFragment(frag: DocumentFragment, children: unknown[]): void {
  const adopted: Node[] = [];
  for (const child of children) {
    for (const node of resolveNodes(child)) {
      adopted.push(...getAdoptedNodes(node));
      if (!node.parentNode) placeNode(frag, node, null);
    }
  }
  setAdoptedNodes(frag, adopted);
}

/** The server's wrapper for a `_fragmentRoot`, if that is next. */
export function hydrateFragmentRoot(render: () => Node): Node | null {
  const next = peekNext();
  if ((next as Element | null)?.localName !== 'mkt-fragment') return null;
  adoptNext();
  pushFrame(next!, 0, true);
  try {
    settle(next!, [render()], null, null);
  } finally {
    popFrame();
  }
  return next;
}

/** What hydration left for the `_spread` of `el`, if anything. */
export function takeLeftovers(el: Element): Map<string, Attr | null> | undefined {
  const leftovers = leftToSpread.get(el);
  leftToSpread.delete(el);
  return leftovers;
}

/** Make the changes in `leftovers` that are not up to `props`. */
export function applyLeftovers(
  el: Element,
  leftovers: Map<string, Attr | null>,
  props: Readonly<Record<string, unknown>>,
  svg: boolean,
): void {
  for (const key in props) {
    leftovers.delete(key === 'className' ? 'class' : svg ? _svgAttributeName(key) : key.toLowerCase());
  }
  applyAttributes(el, leftovers);
}

/** See `renderBranch`. */
export function hydrateBranch(fn: () => Node, isRow: boolean): Node {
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
