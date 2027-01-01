/**
 * portal() - render children into a different DOM subtree.
 *
 * Consistent with show()/each()/switchMatch() - functions not components.
 * Manages its own scope for cleanup when the parent is disposed.
 *
 * Usage:
 *   portal(
 *     () => <Modal title="Hello">Content</Modal>,
 *     document.body
 *   )
 *
 *   portal(
 *     () => <Tooltip>Help text</Tooltip>,
 *     '#tooltip-root'
 *   )
 */

import { createScope, onCleanup } from '@mikata/reactivity';
import { hydration, isHydrating, withoutHydration } from './hydration';
import { unpackFragments } from './dom';
import { isSSR } from './env';
import { followNodes, placeNode, removeNode } from './replaced-nodes';

/**
 * Render content into a target DOM node outside the component tree. The
 * server renders only the placeholder; the content appears on hydration.
 *
 * @param render Function returning the content to render
 * @param target DOM element or CSS selector string
 * @returns A comment node placeholder in the original position
 */
export function portal(
  render: () => Node,
  target: HTMLElement | string
): Node {
  const next = isHydrating() ? hydration!.peekNext() : null;
  const placeholder =
    next?.nodeType === 8 && (next as Comment).data === 'portal'
      ? hydration!.adoptNext()!
      : document.createComment('portal');
  if (isSSR()) return placeholder;

  const container = typeof target === 'string'
    ? document.querySelector(target)
    : target;

  if (!container) {
    if (__DEV__) {
      console.warn(
        `[mikata] portal() target not found: ${target}. Content will not be rendered.`
      );
    }
    return placeholder;
  }

  createScope(() => {
    const content = withoutHydration(render);
    // A fragment empties itself when it is inserted, so keep its children.
    const nodes = followNodes(unpackFragments([content]));
    placeNode(container, content, null);

    onCleanup(() => {
      for (const node of nodes) {
        if (node.parentNode === container) removeNode(node);
      }
    });
  });

  return placeholder;
}
