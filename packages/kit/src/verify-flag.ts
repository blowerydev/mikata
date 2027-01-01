/**
 * How `prerender()` tells `renderRoute()` to verify hydration, without the app's
 * entry-server.tsx having to know about the option.
 *
 * A server build bundles its own copy of this module, while `prerender()` runs
 * from the one in `node_modules`, so this lives on `globalThis`. It is an
 * `AsyncLocalStorage`, so that each of several `prerender()` runs at once, and a
 * normal render next to them, gets its own answer. `prerender.ts` creates it:
 * this module is also used where there is no `node:async_hooks`.
 */

const KEY = Symbol.for('mikata:verify-hydration');

interface VerifyStorage {
  run<T>(verify: boolean, render: () => T): T;
  getStore(): boolean | undefined;
}
const store = globalThis as { [KEY]?: VerifyStorage };

/** Run `render`, in which `renderRoute()` verifies hydration if `verify` is true. */
export function runWithVerify<T>(verify: boolean, create: () => VerifyStorage, render: () => T): T {
  return (store[KEY] ??= create()).run(verify, render);
}

export function _getVerifyHydration(): boolean {
  return store[KEY]?.getStore() ?? false;
}
