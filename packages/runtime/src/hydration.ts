/**
 * The switch between rendering and hydrating.
 *
 * Only `hydrate()` needs the code that adopts the server's nodes, and it is not
 * small. So nothing imports that code but `hydrate()`, which installs it here:
 * an app that only uses `render()` does not get it in its bundle. Everything
 * else reaches it through `hydration`, which is set whenever `isHydrating()`.
 */

import { _noteHydrating } from '@mikata/reactivity';
import type { hydrationCode } from './hydration-code';

export type Hydration = ReturnType<typeof hydrationCode>;

/** Null until the first `hydrate()`. Do not import what is in it directly. */
export let hydration: Hydration | null = null;

export function installHydration(code: Hydration): void {
  hydration = code;
}

/** Put `node`, which a component built by hand, in place of `copy`, which may be the server's. */
export function _replaceServerNode(node: Node, copy: Node): void {
  if (hydration) hydration.replaceServerNode(node, copy);
  else copy.parentNode!.replaceChild(node, copy);
}

/** Hydration leaves `node` alone: the component adds it only in the browser, where it can measure. */
export function _clientOnly(node: Node): void {
  if (hydrating) hydration!.noteForeign(node);
}

let hydrating = false;

export function isHydrating(): boolean {
  return hydrating;
}

export function setHydrating(value: boolean): void {
  hydrating = value;
  if (__DEV__) _noteHydrating(value);
}

/**
 * Run `fn` with adoption switched off, so any nodes it builds are fresh
 * instead of claimed from the server DOM. Used for content the server
 * did not render (e.g. a Suspense fallback shown on the client while the
 * server already emitted the resolved children).
 */
export function withoutHydration<T>(fn: () => T): T {
  const prev = hydrating;
  hydrating = false;
  try {
    return fn();
  } finally {
    hydrating = prev;
  }
}
