/** Nodes a hot update took out of the DOM, and what it put in their place. */
const replacements = new WeakMap<Node, Node>();

export function markReplaced(node: Node, replacement: Node): void {
  replacements.set(node, replacement);
}

/**
 * Follow a rendered node to the one now standing in for it. Code that keeps
 * a node to swap or remove later needs this, because a hot update may have
 * replaced it in the meantime. Returns the node unchanged in production.
 */
export function _latestNode<T extends Node>(node: T): T {
  if (__DEV__) {
    let next = replacements.get(node);
    while (next) {
      node = next as T;
      next = replacements.get(node);
    }
  }
  return node;
}
