import { _detached, _insert, isSSR } from '@mikata/runtime';
import type { MikataContent } from '../../types';

/**
 * Returns the comment that holds a component's place in its parent, and runs
 * `mount` to build its content in `document.body`. The server only renders the
 * comment. Hydration builds the content from scratch: it must not claim the
 * nodes that the server rendered around the comment.
 */
export function createBodyPortal(name: string, mount: () => void): Comment {
  // The server's hydration check runs as a client, but in a DOM without a body.
  if (!isSSR() && document.body) _detached(mount);
  return document.createComment(name);
}

/**
 * Append `children` to an element of a body portal. Only text on its own
 * follows its signals: reading `children` again would rebuild all elements.
 */
export function insertChildren(parent: HTMLElement, props: { children?: MikataContent }): void {
  const children = props.children;
  const isText = typeof children === 'string' || typeof children === 'number';
  _insert(parent, isText ? () => props.children : children);
}
