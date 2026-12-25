/**
 * Hot Module Replacement (HMR) support for Mikata.
 *
 * The compiler injects HMR boundary code that registers component
 * functions and accepts hot updates. When a module is updated, the
 * runtime swaps the component function and re-renders affected instances.
 *
 * State is NOT preserved across HMR - components re-run from scratch
 * with fresh state. This matches SolidJS's approach: since components
 * are setup functions that run once, preserving the old reactive scope
 * while running new setup code would create inconsistencies.
 */

import { getCurrentScope, runWithOwner, type Scope } from '@mikata/reactivity';
import { _createComponent, disposeComponent, moveComponentScope } from './component';
import { renderBranch } from './control-flow';
import { markReplaced } from './replaced-nodes';

/**
 * A tracked component instance that can be re-rendered on HMR.
 */
interface HMRComponentInstance {
  /** The DOM node this component rendered */
  node: Node;
  /** The component's own scope. Null for an error node. */
  scope: Scope | null;
  /** The scope the component was created under; its replacement goes there too. */
  owner: Scope | null;
  /** The props passed to this instance */
  props: Record<string, unknown>;
}

type AnyComponent = (props: any) => Node | null;

/**
 * Registry mapping component IDs to their latest function and active instances.
 */
interface HMRRegistryEntry {
  /** The latest version of the component function */
  current: AnyComponent;
  /**
   * Instances rendered since the last hot update. Unmounted ones are not
   * removed; `_hotReplace` skips those whose scope is disposed.
   */
  instances: Set<HMRComponentInstance>;
}

const registry = new Map<string, HMRRegistryEntry>();

/** The component each proxy was registered with. */
const proxied = new WeakMap<AnyComponent, AnyComponent>();

/**
 * Register a component function for HMR tracking.
 * Called by the compiler-injected code.
 *
 * Returns a proxy component function that:
 * 1. Always delegates to the latest registered version
 * 2. Tracks instances for later replacement
 */
export function _registerComponent<P extends Record<string, unknown>>(
  id: string,
  Comp: (props: P) => Node | null
): (props: P) => Node | null {
  let entry = registry.get(id);
  if (!entry) {
    entry = { current: Comp, instances: new Set() };
    registry.set(id, entry);
  }
  // Always update to latest version
  entry.current = Comp;

  return createProxy(id, Comp);
}

/** A component that delegates to the latest version and tracks its instances. */
function createProxy<P extends Record<string, unknown>>(
  id: string,
  Comp: (props: P) => Node | null
): (props: P) => Node | null {
  function HMRProxy(props: P): Node | null {
    const currentEntry = registry.get(id);
    if (!currentEntry) return Comp(props);

    const result = currentEntry.current(props);
    if (!result) return result;

    const scope = getCurrentScope();
    currentEntry.instances.add({
      node: result,
      scope,
      owner: scope?.parent ?? null,
      props,
    });

    return result;
  }

  // Copy over the original name for debugging
  Object.defineProperty(HMRProxy, 'name', { value: Comp.name || id });
  proxied.set(HMRProxy, Comp);

  return HMRProxy;
}

/** Point every instance rooted at `from` to `to`. */
function retarget(from: Node, to: Node): void {
  for (const entry of registry.values()) {
    for (const instance of entry.instances) {
      if (instance.node === from) instance.node = to;
    }
  }
}

/**
 * Accept a hot update for a component.
 * Called by the compiler-injected `import.meta.hot.accept()` callback.
 *
 * Replaces all active instances with the new component version. Without
 * `NewComp`, uses the version registered last: an updated module registers
 * its components as it evaluates, before the accept callback runs.
 */
export function _hotReplace(id: string, NewComp?: AnyComponent): void {
  // The accept callback passes the new module's proxy. Storing that as
  // `current` would make the proxy call itself, so unwrap it.
  const latest = NewComp && (proxied.get(NewComp) ?? NewComp);

  const entry = registry.get(id);
  if (!entry) {
    // First registration - nothing to replace
    if (latest) registry.set(id, { current: latest, instances: new Set() });
    return;
  }

  if (latest) entry.current = latest;
  const Proxy = createProxy(id, entry.current);

  // Re-render all live instances
  const instancesToUpdate = [...entry.instances];
  entry.instances.clear();

  for (const instance of instancesToUpdate) {
    const { node, props, scope, owner } = instance;
    if (scope?.disposed || owner?.disposed) continue;
    if (node.nodeType === 11) {
      // A fragment emptied itself on insertion, so there is no root to swap.
      entry.instances.add(instance);
      console.warn(
        `[mikata:hmr] "${id}" returns a fragment and can't be updated in place. ` +
        `Reload the page to see the change.`
      );
      continue;
    }
    // Null while something holds the node back, like a pending Suspense.
    // Its replacement is then found through `markReplaced`.
    const parent = node.parentNode;

    const nextSibling = node.nextSibling;

    // A component that returns another component's node shares it, and the
    // node then holds the outermost scope. Keep that one alive.
    const shared = moveComponentScope(node, scope);
    if (shared) scope?.dispose();
    else disposeComponent(node);
    parent?.removeChild(node);

    // Put `newNode` in place of `node`, also for components sharing it.
    const replaceWith = (newNode: Node) => {
      parent?.insertBefore(newNode, nextSibling);
      markReplaced(node, newNode);
      if (!shared) return;
      shared(newNode);
      retarget(node, newNode);
    };

    // Create new instance - the proxy will track it automatically
    try {
      let created!: Node;
      const root = runWithOwner(owner, () =>
        renderBranch(() => (created = _createComponent(Proxy, props)))
      );
      // The new version may return a fragment, which gets a single root here.
      if (root !== created) retarget(created, root);
      replaceWith(root);
    } catch (err) {
      // On error, insert an error overlay instead of crashing
      if (__DEV__) {
        const errorNode = document.createElement('div');
        errorNode.style.cssText =
          'padding:16px;margin:8px;background:#fef2f2;border:2px solid #ef4444;' +
          'border-radius:8px;color:#991b1b;font-family:monospace;white-space:pre-wrap;font-size:13px';
        errorNode.textContent = `[HMR] Error re-rendering component:\n${(err as Error).message}\n\n${(err as Error).stack ?? ''}`;
        replaceWith(errorNode);

        // Track this error node so the next successful HMR can replace it
        entry.instances.add({ node: errorNode, scope: null, owner, props });
      }
      console.error('[mikata:hmr] Error during hot replacement:', err);
    }
  }

  if (__DEV__) {
    console.log(`[mikata:hmr] Updated ${instancesToUpdate.length} instance(s) of component "${id}"`);
  }
}

/**
 * Check if HMR is active (Vite dev server running).
 */
export function _isHMRActive(): boolean {
  try {
    // @ts-expect-error - import.meta.hot is Vite-specific
    return !!import.meta.hot;
  } catch {
    return false;
  }
}

/**
 * Create a stable HMR component ID from file path and component name.
 */
export function createHMRId(filePath: string, componentName: string): string {
  return `${filePath}::${componentName}`;
}
