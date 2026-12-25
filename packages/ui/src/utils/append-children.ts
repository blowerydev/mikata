import { isHydrating } from '@mikata/runtime';

/**
 * Append a component's `children` to `parent` in JSX order.
 *
 * Call it inside an `adoptElement` setup. Mikata components attach themselves
 * to the enclosing setup element as soon as `props.children` is read, while
 * plain JSX elements stay detached. Appending only the detached nodes would
 * put them after every component, so when any child is detached all of them
 * are appended again. Nothing moves when every child is already in place.
 */
export function appendChildren(
  parent: Node,
  children: Node | readonly Node[] | null | undefined,
): void {
  if (!children) return;
  const nodes = Array.isArray(children) ? (children as readonly Node[]) : [children as Node];
  if (nodes.every((node) => node.parentNode === parent)) return;
  if (isHydrating()) return hydrateDetached(parent, nodes);
  for (const node of nodes) parent.appendChild(node);
}

/**
 * During hydration adopted children are already in place. A detached one was
 * built by hand, such as an icon, so it takes the place of its server copy.
 * Fragments stay out: their contents were adopted without them.
 */
function hydrateDetached(parent: Node, nodes: readonly Node[]): void {
  const server = [...parent.childNodes];
  const hasFragment = nodes.some((node) => node.nodeType === 11);
  const offset = server.length - nodes.length;
  nodes.forEach((node, i) => {
    if (node.parentNode === parent || node.nodeType === 11) return;
    const copy = hasFragment ? undefined : server[offset + i];
    if (copy && copy.nodeName === node.nodeName && !nodes.includes(copy as Node)) {
      parent.replaceChild(node, copy);
    } else {
      parent.appendChild(node);
    }
  });
}
