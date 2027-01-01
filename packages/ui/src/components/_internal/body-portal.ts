import { _detached, isSSR } from '@mikata/runtime';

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
