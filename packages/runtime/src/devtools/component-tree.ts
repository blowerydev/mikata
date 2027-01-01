import type { Scope } from '@mikata/reactivity';
import { holdNode, type NodeHolder } from '../replaced-nodes';

export interface ComponentTreeNode extends NodeHolder {
  name: string;
  scope: Scope;
  /** performance.now() at mount. */
  mountedAt: number;
}

export interface ComponentTreeSnapshot {
  name: string;
  children: ComponentTreeSnapshot[];
  inDOM: boolean;
  /** Live reference to the DOM node - used for hover/highlight. */
  domNode: Node;
  mountedAt: number;
}

/** Mounted components by their scope, in creation order. */
const mounted = new Map<Scope, ComponentTreeNode>();
const nodeToComponent = new WeakMap<Node, ComponentTreeNode>();

/** Record a component until its scope is disposed. */
export function trackComponent(name: string, domNode: Node, scope: Scope): void {
  const entry: ComponentTreeNode = holdNode({
    name,
    node: domNode,
    scope,
    outer: null,
    mountedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
  });
  mounted.set(scope, entry);
  nodeToComponent.set(domNode, entry);
  scope.addCleanup(() => {
    mounted.delete(scope);
    if (nodeToComponent.get(domNode) === entry) nodeToComponent.delete(domNode);
  });
}

export function getComponentTree(): ComponentTreeSnapshot[] {
  const roots: ComponentTreeSnapshot[] = [];
  const snapshots = new Map<Scope, ComponentTreeSnapshot>();
  for (const { scope, name, node: domNode, mountedAt } of mounted.values()) {
    snapshots.set(scope, {
      name,
      inDOM: !!domNode.parentNode || domNode.isConnected,
      children: [],
      domNode,
      mountedAt,
    });
  }
  for (const [scope, snapshot] of snapshots) {
    let owner = scope.parent;
    while (owner && !snapshots.has(owner)) owner = owner.parent;
    (owner ? snapshots.get(owner)!.children : roots).push(snapshot);
  }
  return roots;
}

export function findComponentForElement(el: Node | null): ComponentTreeNode | null {
  let cur: Node | null = el;
  while (cur) {
    const entry = nodeToComponent.get(cur);
    if (entry) return entry;
    cur = cur.parentNode;
  }
  return null;
}

export function countComponents(): number {
  return mounted.size;
}
