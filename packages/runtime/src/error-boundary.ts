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
import { hydration, isHydrating } from './hydration';
import { markFallback, markRoot } from './server-marks';
import { _child, _createFragment, _detached, detachOnThrow, placeAll } from './dom';
import { renderBranch } from './control-flow';
import { isSSR } from './env';
import { _heldRoot, _holdNode, _swapNode } from './replaced-nodes';

interface ErrorBoundaryProps {
  fallback: (error: Error, reset: () => void) => Node;
  children: Node | Node[];
}

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

/**
 * Normalize a `children` value to one node: a lone node passes through;
 * anything else is collected into a fragment. During hydration the children
 * are already in the page and stay there (see `_createFragment`).
 */
export function resolveChildren(children: unknown): Node {
  const nodes = placeAll(children);
  return nodes.length === 1 ? nodes[0]! : _createFragment(nodes);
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

  const current = _holdNode(document.createComment('error-boundary'), getCurrentScope());
  let branchScope: Scope | null = null;

  const renderFallback = (error: Error): Node => {
    let node!: Node;
    branchScope = createScope(() => {
      node = renderBranch(() => props.fallback(error, reset));
    });
    return isSSR() ? markFallback(node) : node;
  };

  const renderChildren = (): Node => {
    let node!: Node;
    // If the server sent the fallback, there is nothing for the children to
    // adopt. They usually throw here too, and then the fallback adopts it.
    const h = isHydrating() ? hydration! : null;
    const serverFallback = h?.findFallback();
    // Otherwise the server rendered the children. If they throw here, they may
    // have claimed some of its nodes, so a new fallback replaces all of them.
    const serverChildren = serverFallback ? null : h?.enterBoundary();
    try {
      branchScope = createScope(() => {
        getCurrentScope()!.errorHandler = (err) => setState({ error: toError(err) });
        const render = (): Node => renderBranch(() => resolveChildren(_child(() => props.children)));
        node = serverFallback ? _detached(render) : detachOnThrow(render);
        if (isSSR()) markRoot(node, 'boundary');
      });
    } catch (err) {
      // createScope already disposed the partially built subtree.
      branchScope = null;
      if (serverChildren) {
        node = _detached(() => renderFallback(toError(err)));
        h!.replaceBoundary(node, serverChildren);
        return node;
      }
      if (serverFallback) h!.enterFallback(serverFallback);
      return renderFallback(toError(err));
    }
    if (serverFallback) h!.replaceFallback(node, serverFallback);
    return node;
  };

  renderEffect(() => {
    const { error } = state();

    if (branchScope) {
      branchScope.dispose();
      branchScope = null;
    }

    _swapNode(current, error ? renderFallback(error) : renderChildren());
  });

  return _heldRoot(current);
}
