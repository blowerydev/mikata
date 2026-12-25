/**
 * Prerender → renderRoute signalling for hydration verification.
 *
 * Prerender flips `_setVerifyHydration(true)` for the duration of a build
 * so every page render runs `renderToString({ verifyHydration: true })`
 * without forcing users' entry-server.tsx to learn about the option.
 * `renderRoute` reads the flag as its default.
 *
 * Kept in its own module so `prerender.ts` can set the flag without
 * importing `server.ts`.
 */

let on = false;

export function _setVerifyHydration(value: boolean): void {
  on = value;
}

export function _getVerifyHydration(): boolean {
  return on;
}
