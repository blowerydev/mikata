/**
 * Suspense - render a fallback until every registered async query has
 * resolved at least once. After the first successful mount of children,
 * the boundary stays "ready" and later refetches do not re-trigger the
 * fallback (use `isFetching` locally for per-query spinners).
 *
 * Queries opt in with `createQuery({ suspend: true })`. They locate the
 * nearest boundary by walking scope.contexts for a shared symbol, so
 * `@mikata/store` does not need to import from `@mikata/runtime`.
 */

import {
  signal,
  effect,
  renderEffect,
  untrack,
  createScope,
  getCurrentScope,
  type ReadSignal,
  type Scope,
} from '@mikata/reactivity';
import { renderBranch } from './control-flow';
import { resolveChildren } from './error-boundary';
import { withoutHydration } from './hydration';
import { _child } from './dom';
import { MOUNT_QUEUE_KEY, releaseMountQueue, type MountQueue } from './component';
import { _heldRoot, _holdNode, _swapNode, replaceNode } from './replaced-nodes';
import { isSSR } from './env';

/**
 * Wire protocol between `Suspense` (runtime) and `createQuery` (store):
 * both sides agree on this symbol via `Symbol.for` so neither package has
 * to import the other. The registered shape is `{ register(isLoading) }`.
 */
export const SUSPENSE_CONTEXT_KEY: symbol = Symbol.for('mikata:suspense-boundary');

/**
 * Wire protocol between `Suspense` (runtime) and `renderToStream` (server)
 * for per-boundary out-of-order streaming.
 */
const SSR_STREAM_COLLECTOR_KEY: symbol = Symbol.for('mikata:ssr-stream-collector');

interface SSRStreamCollector {
  registerBoundary(
    fallbackNode: Node,
    getChildNode: () => Node,
    ready: ReadSignal<boolean>,
  ): Node;
}

function findSSRStreamCollector(): SSRStreamCollector | null {
  let scope = getCurrentScope();
  while (scope) {
    const entry = scope.getContext(SSR_STREAM_COLLECTOR_KEY);
    if (entry) return entry as SSRStreamCollector;
    scope = scope.parent;
  }
  return null;
}

export interface SuspenseBoundary {
  /** Called by a suspending async source at creation. */
  register(isLoading: ReadSignal<boolean>): void;
}

export interface SuspenseProps {
  /** Node (or a factory that returns one) shown while any registered query is in initial load. */
  fallback: Node | (() => Node);
  /**
   * Child nodes (from JSX, where the compiler wraps `children` in a lazy
   * getter so child components run inside the boundary's scope) or a factory
   * function `() => Node | Node[]` when calling `Suspense(...)` directly
   * outside JSX.
   */
  children: Node | Node[] | (() => Node | Node[]);
}

/**
 * Render `fallback` until every query created inside `children` (with
 * `suspend: true`) has resolved once, then swap in `children`. Never
 * reverts back - refetches after the initial load do not re-trigger the
 * fallback.
 *
 * Children are built first (so their queries can register), then either
 * they or the fallback occupy the boundary's slot; there is no wrapper
 * element. During hydration the children adopt the server's nodes; if
 * their data is not ready yet, a fresh fallback replaces them until it is.
 */
export function Suspense(props: SuspenseProps): Node {
  // The isLoading signal of every query registered with this boundary.
  const [loadings, setLoadings] = signal<ReadSignal<boolean>[]>([]);
  const [ready, setReady] = signal(false);

  const boundary: SuspenseBoundary = {
    register(isLoading) {
      if (untrack(ready)) return;
      setLoadings([...untrack(loadings), isLoading]);
    },
  };

  const mounts: MountQueue = { waiting: null };

  // Build children eagerly inside a scope that exposes the boundary, so
  // queries synchronously report their loading state during setup before
  // we decide whether to show the fallback. The scope is owned by this
  // component's scope and disposes with it.
  let childNode!: Node;
  createScope(() => {
    getCurrentScope()!.setContext(SUSPENSE_CONTEXT_KEY, boundary);
    getCurrentScope()!.setContext(MOUNT_QUEUE_KEY, mounts);
    childNode = renderBranch(() => {
      const raw = _child(() => props.children);
      return resolveChildren(typeof raw === 'function' ? _child(raw as () => unknown) : raw);
    });
  });

  // Flip to ready the first time every registered query has cleared.
  // Sticky: nothing sets `ready` back to false, so later refetches don't
  // bring the fallback back.
  effect(() => {
    const list = loadings();
    if (list.length === 0 && !untrack(ready)) {
      setReady(true);
      return;
    }
    const anyLoading = list.some((s) => s());
    if (!anyLoading && !untrack(ready)) {
      setReady(true);
    }
  });

  if (untrack(ready)) return childNode;
  mounts.waiting = [];

  let fallbackScope: Scope | null = null;
  let fallbackNode!: Node;
  fallbackScope = createScope(() => {
    fallbackNode = withoutHydration(() =>
      renderBranch(() =>
        typeof props.fallback === 'function'
          ? (props.fallback as () => Node)()
          : props.fallback,
      ),
    );
  });
  // Either may swap its root while it waits, also when it is not in the page.
  const owner = getCurrentScope();
  const child = _holdNode(childNode, owner);
  const current = _holdNode(fallbackNode, owner);
  // Hydration: the children adopted the server's nodes in place. Swap the
  // fallback in over them until the data arrives.
  replaceNode(childNode, fallbackNode);

  // Per-boundary out-of-order streaming: during `renderToStream()`, wrap only
  // this Suspense boundary's fallback in a replaceable slot so the outer
  // static shell stays untouched and sibling boundaries stream independently.
  if (isSSR()) {
    const collector = findSSRStreamCollector();
    if (collector) {
      return collector.registerBoundary(fallbackNode, () => child.node, ready);
    }
  }

  renderEffect(() => {
    if (!ready() || !fallbackScope) return;
    _swapNode(current, child.node);
    fallbackScope.dispose();
    fallbackScope = null;
    releaseMountQueue(mounts);
  });

  return _heldRoot(current);
}
