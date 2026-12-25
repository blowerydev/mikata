/**
 * ErrorBoundary - catches errors thrown by its children and displays a
 * fallback UI instead.
 *
 * Two kinds of error are caught:
 *   - errors thrown synchronously while the children are being set up;
 *   - errors thrown later by effects the children own (routed here by the
 *     scheduler through the child scope's `errorHandler`).
 *
 * No wrapper element is added: the boundary swaps its children's root
 * for the fallback's root in place, like `show()`. Multi-root children
 * use the same `<mkt-slot>` convention as other control flow.
 */

import {
  createScope,
  getCurrentScope,
  renderEffect,
  signal,
  type Scope,
} from '@mikata/reactivity';
import { isNodeLike } from './dom';
import { renderBranch } from './control-flow';
import { _latestNode } from './replaced-nodes';

interface ErrorBoundaryProps {
  fallback: (error: Error, reset: () => void) => Node;
  children: Node | Node[];
}

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

/**
 * Normalize a `children` value to one node: a lone node passes through;
 * anything else is collected into a fragment (strings become text nodes).
 */
export function resolveChildren(children: unknown): Node {
  const list = Array.isArray(children) ? children : [children];
  if (list.length === 1 && isNodeLike(list[0])) return list[0] as Node;
  const frag = document.createDocumentFragment();
  for (const child of list) {
    if (isNodeLike(child)) frag.appendChild(child as Node);
    else if (child != null) frag.appendChild(document.createTextNode(String(child)));
  }
  return frag;
}

/**
 * Wrap children in an error boundary. If any child throws during
 * rendering, or an effect inside the children throws later, the fallback
 * is shown instead. `reset()` disposes the fallback and renders the
 * children again.
 *
 * Usage:
 *   <ErrorBoundary fallback={(err, reset) => <p>{err.message} <button onClick={reset}>Retry</button></p>}>
 *     <RiskyComponent />
 *   </ErrorBoundary>
 */
export function ErrorBoundary(props: ErrorBoundaryProps): Node {
  // A fresh object per transition, so `reset()` re-renders even when the
  // previous state was also "no error" (e.g. after a setup-time throw).
  const [state, setState] = signal<{ error: Error | null }>({ error: null });
  const reset = (): void => setState({ error: null });

  let currentNode: Node = document.createComment('error-boundary');
  let branchScope: Scope | null = null;

  const renderFallback = (error: Error): Node => {
    let node!: Node;
    branchScope = createScope(() => {
      node = renderBranch(() => props.fallback(error, reset));
    });
    return node;
  };

  const renderChildren = (): Node => {
    let node!: Node;
    try {
      branchScope = createScope(() => {
        getCurrentScope()!.errorHandler = (err) => setState({ error: toError(err) });
        node = renderBranch(() => resolveChildren(props.children));
      });
    } catch (err) {
      // createScope already disposed the partially built subtree.
      branchScope = null;
      return renderFallback(toError(err));
    }
    return node;
  };

  renderEffect(() => {
    const { error } = state();

    if (branchScope) {
      branchScope.dispose();
      branchScope = null;
    }

    const next = error ? renderFallback(error) : renderChildren();
    currentNode = _latestNode(currentNode);
    if (next !== currentNode && currentNode.parentNode) {
      currentNode.parentNode.replaceChild(next, currentNode);
    }
    currentNode = next;
  });

  return currentNode;
}
