/**
 * Prerender → renderRoute signalling for hydration verification.
 *
 * Prerender flips `_setVerifyHydration(true)` for the duration of a build
 * so every page render runs `renderToString({ verifyHydration: true })`
 * without forcing users' entry-server.tsx to learn about the option.
 * `renderRoute` reads the flag as its default.
 *
 * A server build bundles its own copy of this module, while `prerender()`
 * runs from the one in `node_modules`, so the flag lives on `globalThis`.
 *
 * Kept in its own module so `prerender.ts` can set the flag without
 * importing `server.ts`.
 */

const KEY = Symbol.for('mikata:verify-hydration');
const store = globalThis as { [KEY]?: boolean };

export function _setVerifyHydration(value: boolean): void {
  store[KEY] = value;
}

export function _getVerifyHydration(): boolean {
  return store[KEY] ?? false;
}
