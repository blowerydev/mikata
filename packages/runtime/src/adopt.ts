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

interface Frame {
  parent: Node;
  next: Node | null;
}

let hydrating = false;
const stack: Frame[] = [];

export function isHydrating(): boolean {
  return hydrating;
}

/**
 * Begin a hydration pass with `root` (the container the user handed to
 * `hydrate`) as the top-level parent. All `adoptNext` calls until
 * `endHydration()` pop from this parent's children first.
 */
export function beginHydration(root: Node): void {
  hydrating = true;
  stack.length = 0;
  stack.push({ parent: root, next: root.firstChild });
}

export function endHydration(): void {
  hydrating = false;
  stack.length = 0;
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
 * `tag` is the lowercase tag the caller is about to use. Icons built by hand
 * (`createIcon()`) never claim their server `<svg>`, so one left at the cursor
 * is stepped over when the caller wants something else.
 */
export function adoptNext(tag?: string): Node | null {
  if (!hydrating || stack.length === 0) return null;
  const frame = stack[stack.length - 1]!;
  let node = frame.next;
  while (node) {
    frame.next = node.nextSibling;
    // Only adopt element / text / comment nodes the compiler actually
    // produces. DocumentType and friends never appear in compiled output.
    const t = node.nodeType;
    const unclaimedIcon = tag !== undefined && tag !== 'svg' && (node as Element).localName === 'svg';
    if (!unclaimedIcon && (t === 1 || t === 3 || t === 8)) return node;
    node = frame.next;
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
export function pushFrame(parent: Node, start: number | Node | null = 0): void {
  let next: Node | null;
  if (typeof start === 'number') {
    next = start === 0 ? parent.firstChild : parent.childNodes[start] ?? null;
  } else {
    next = start && start.parentNode === parent ? start : parent.firstChild;
  }
  stack.push({ parent, next });
}

export function popFrame(): void {
  stack.pop();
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
  let node = stack[stack.length - 1]!.next;
  while (node) {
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
