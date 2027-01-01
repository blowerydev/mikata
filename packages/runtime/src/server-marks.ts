/** Server only: notes on rendered nodes that tell hydration what they are. */

import { onCleanup } from '@mikata/reactivity';

/**
 * Attribute the server puts on the root of an `ErrorBoundary` fallback. Without
 * it the boundary would hydrate its children first, and they would claim the
 * fallback's nodes and the siblings after it before they throw.
 */
export const FALLBACK_ATTRIBUTE = 'data-mkt-fallback';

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

/**
 * Server only: note that `element` is there for the runtime, not for the app. The
 * HTML has comments in place of it where the parser would not leave it, as in a table.
 */
export function markWrapper(element: Node): void {
  (element as Node & { _role?: string })._role = 'wrapper';
}
