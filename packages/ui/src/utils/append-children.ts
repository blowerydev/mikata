import { _child, _detached, _hydrateChildren, isHydrating } from '@mikata/runtime';
import type { MikataContent } from '../types';

/**
 * Append a component's `children` to `parent` in JSX order, and keep them up to
 * date. Call it inside an `adoptElement` setup or for an element of a body portal.
 *
 * Pass the prop as a function: then it follows the signals it reads, and the
 * components in it hydrate as children of `parent`. A value that is already
 * there also works, for a prop that is not `children`.
 *
 * Mikata components attach themselves to the enclosing setup element as soon as
 * they are created, while plain JSX elements stay detached. Appending only the
 * detached nodes would put them after every component, so when any child is
 * detached all of them are appended again.
 *
 * `following` is how many elements the component always adds to `parent` after
 * its children. Hydration needs it to find the server's copies.
 */
export function appendChildren(
  parent: Node,
  children: MikataContent | (() => MikataContent),
  following = 0,
): void {
  const read = typeof children === 'function'
    ? () => _child(children) as MikataContent
    : () => children;
  if (isHydrating()) return _hydrateChildren(parent, read, following);
  const nodes = toNodes(read());
  if (nodes.every((node) => node.parentNode === parent)) return;
  for (const node of nodes) parent.appendChild(node);
}

/**
 * Read a prop that decides which elements a component creates, before those
 * exist. Returns its content for `appendChildren`, which follows signals, or
 * null if there is none and never will be.
 */
export function readContent(read: () => MikataContent): MikataContent {
  const content = _detached(() => _child(read)) as MikataContent;
  return typeof content === 'boolean' ? null : content;
}

function toNodes(content: MikataContent): Node[] {
  if (content == null || typeof content === 'boolean') return [];
  if (Array.isArray(content)) return content.flatMap(toNodes);
  if (typeof content === 'function') return toNodes(_child(content) as MikataContent);
  if (typeof content === 'object') return [content as Node];
  return [document.createTextNode(String(content))];
}
