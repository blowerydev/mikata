/**
 * Helpers for the plugin's `transformIndexHtml` hook: the color-scheme
 * init script, serialized pre-hydration scripts, and CSS href
 * normalization.
 *
 * These tags go in `<head>` to avoid a flash on first paint. The color
 * scheme has to be set before CSS paints, which is earlier than the JS
 * bundle runs. CSS imported from JS is only injected by Vite's dev server
 * once that module executes, so stylesheets are linked directly instead.
 */

export interface ColorSchemeInitOptions {
  /**
   * localStorage key the script reads the user's saved preference from.
   * The same key must be used by the app's theme-toggle UI when writing.
   * Default: `'mikata-color-scheme'`.
   */
  storageKey?: string;
  /**
   * Attribute written to `<html>`. `@mikata/ui`'s component styles read
   * `data-mkt-color-scheme`, which is the default; pass a custom value if
   * your app uses a different convention.
   */
  attribute?: string;
  /**
   * Value used when the script throws, e.g. because localStorage is
   * blocked. The system preference is not consulted in that case.
   * Default: `'light'`.
   */
  fallback?: 'light' | 'dark';
}

const DEFAULT_STORAGE_KEY = 'mikata-color-scheme';
const DEFAULT_ATTRIBUTE = 'data-mkt-color-scheme';
const DEFAULT_FALLBACK = 'light';

/**
 * Inline `<script>` body for `<head>`. Kept small - this is parser-blocking
 * content between `<head>` open and the first CSS `<link>`, so every byte
 * is on the critical path.
 *
 * The quotes around each interpolated value come from `JSON.stringify`, so
 * a storage key with a quote or newline stays safe when the caller mis-reads
 * the docs and passes something exotic.
 */
export function buildColorSchemeInitScript(
  options: ColorSchemeInitOptions = {},
): string {
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const attribute = options.attribute ?? DEFAULT_ATTRIBUTE;
  const fallback = options.fallback ?? DEFAULT_FALLBACK;
  const keyLit = JSON.stringify(storageKey);
  const attrLit = JSON.stringify(attribute);
  const fallbackLit = JSON.stringify(fallback);
  return (
    `(function(){try{` +
    `var s=localStorage.getItem(${keyLit});` +
    `var r=s==='light'||s==='dark'?s:` +
    `(typeof matchMedia!=='undefined'&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');` +
    `document.documentElement.setAttribute(${attrLit},r);` +
    `}catch(_){document.documentElement.setAttribute(${attrLit},${fallbackLit});}})();`
  );
}

/**
 * Normalize a user-supplied CSS entry to the shape `<link href>` expects.
 * Accepts:
 *   - `'/src/styles.css'`  → used verbatim (Vite absolute-from-root)
 *   - `'src/styles.css'`   → prefixed with `/`
 *   - `'./src/styles.css'` → stripped to `/src/styles.css`
 *
 * Anything that already looks like a URL (http:, https:, //) is passed
 * through untouched, so users can link a CDN stylesheet the same way.
 */
export function normalizeCssHref(href: string): string {
  if (/^(?:https?:)?\/\//.test(href)) return href;
  if (href.startsWith('/')) return href;
  if (href.startsWith('./')) return '/' + href.slice(2);
  return '/' + href;
}

/**
 * A self-contained function meant to run synchronously in `<head>`
 * before any other JS or CSS paints. Serialized via
 * `Function.prototype.toString()` and inlined into the SSR HTML, so:
 *
 *   - No closures over outer scope. The serialized text is the only
 *     thing that ships - if it references `myFlag` declared in the
 *     module above it, the runtime will throw `ReferenceError`.
 *   - No module imports, no TS-only helpers. Plain ES syntax only.
 *   - Synchronous. Code after an `await` runs later and may miss first
 *     paint.
 *   - Keep it small. This is on the critical path between
 *     `<head>` open and the first CSS link.
 *
 * The classic use case is mirroring state the server can't see
 * (localStorage, navigator features, viewport DPR) into `<html>`
 * attributes so the SSR markup matches what the client would compute
 * and the user never sees a flash through the SSR default.
 */
export type PreHydrationScript = () => void;

/**
 * Serialize a single pre-hydration function as an inline IIFE. The
 * caller is responsible for the constraints in `PreHydrationScript`.
 */
export function buildPreHydrationScript(fn: PreHydrationScript): string {
  return `(${fn.toString()})();`;
}

/**
 * Serialize a list of pre-hydration functions as a single concatenated
 * inline script. Each runs in declaration order. Returning a single
 * combined `<script>` body keeps the parser-blocking surface minimal -
 * one script tag, no extra HTTP / parse cost per entry.
 */
export function buildPreHydrationScripts(
  fns: ReadonlyArray<PreHydrationScript>,
): string {
  return fns.map(buildPreHydrationScript).join('');
}
