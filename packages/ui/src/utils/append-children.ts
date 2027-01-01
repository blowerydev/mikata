import { renderEffect } from '@mikata/reactivity';
import { _hydrateChildren, isHydrating } from '@mikata/runtime';
import type { MikataContent } from '../types';

/**
 * Append a component's `children` to `parent` in JSX order.
 *
 * Call it inside an `adoptElement` setup. Pass the prop as a function, so that
 * the components in it hydrate as children of `parent`; a value that is already
 * there also works for a prop that is not `children`.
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
  const read = typeof children === 'function' ? children : () => children;
  if (isHydrating()) return _hydrateChildren(parent, read, following);
  const nodes = toNodes(read());
  if (nodes.every((node) => node.parentNode === parent)) return;
  for (const node of nodes) parent.appendChild(node);
}

/**
 * Show a component's `children` as the only content of `parent`, and follow the
 * signals they read. A change builds all of them again, so this is for labels.
 * Call it inside an `adoptElement` setup.
 */
export function renderChildren(parent: HTMLElement, props: { children?: MikataContent }): void {
  renderEffect(() => {
    if (isHydrating()) return appendChildren(parent, () => props.children);
    const children = props.children;
    if (children == null || typeof children !== 'object') {
      const text = children == null || typeof children === 'boolean' ? '' : String(children);
      if (parent.textContent !== text || parent.firstElementChild) parent.textContent = text;
    } else {
      parent.replaceChildren(...toNodes(children));
    }
  });
}

function toNodes(content: MikataContent): Node[] {
  if (content == null || typeof content === 'boolean') return [];
  if (Array.isArray(content)) return content.flatMap(toNodes);
  if (typeof content === 'object') return [content as Node];
  return [document.createTextNode(String(content))];
}
