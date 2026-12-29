/**
 * Environment flag — `@mikata/server` flips this for the duration of a
 * `renderToString()` call so the runtime can skip browser-only work
 * (onMount callbacks, dev tool installation, etc.) during SSR.
 *
 * Kept in its own module so every package that cares can import the
 * same source of truth without pulling the server bundle.
 */

let ssr = false;
let ssrStoreGetter: (() => boolean | undefined) | null = null;

export function isSSR(): boolean {
  const scoped = ssrStoreGetter?.();
  return scoped !== undefined ? scoped : ssr;
}

/** Called by `@mikata/server` before running a component tree. */
export function _setSSR(active: boolean): void {
  ssr = active;
}

/**
 * Install a per-async-context SSR flag reader (used by `@mikata/server` with
 * `AsyncLocalStorage` so concurrent SSR requests don't stomp on a shared boolean).
 */
export function _setSSRStore(getter: (() => boolean | undefined) | null): void {
  ssrStoreGetter = getter;
}
