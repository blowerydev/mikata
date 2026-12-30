/**
 * Core types for @mikata/router.
 */

import type { ReadSignal } from '@mikata/reactivity';
export type { ReadSignal } from '@mikata/reactivity';

// ---------------------------------------------------------------------------
// Path param inference
// ---------------------------------------------------------------------------

/**
 * Extracts the union of param names from a path literal.
 *   ExtractParams<'/users/:id'>            → 'id'
 *   ExtractParams<'/users/:id/posts/:pid'> → 'id' | 'pid'
 *   ExtractParams<'/about'>                → never
 */
export type ExtractParams<P extends string> =
  P extends `${string}:${infer Param}/${infer Rest}`
    ? Param | ExtractParams<`/${Rest}`>
    : P extends `${string}:${infer Param}`
      ? Param
      : never;

/**
 * Params record inferred from a path literal. Falls back to an open
 * `Record<string, string>` when no params are declared.
 */
export type PathParams<P extends string> = [ExtractParams<P>] extends [never]
  ? Record<string, string>
  : { [K in ExtractParams<P>]: string };

// ---------------------------------------------------------------------------
// Search Param Definitions
// ---------------------------------------------------------------------------

export interface SearchParamDef<T = unknown> {
  parse: (raw: string | null) => T;
  // Method syntax, so a def for any `T` fits a route's `search` record.
  serialize(value: T): string;
  defaultValue: T;
  /**
   * Phantom field used only by `InferSearchSchema` to recover the parsed type
   * at the type level. Never populated at runtime.
   */
  readonly __type?: T;
}

/**
 * Given a `{ key: SearchParamDef<T> }` schema, yields `{ key: T }`.
 *   const schema = { tab: searchParam.string('home'), page: searchParam.number(1) };
 *   type S = InferSearchSchema<typeof schema>; // { tab: string; page: number }
 */
export type InferSearchSchema<T> = {
  [K in keyof T]: T[K] extends SearchParamDef<infer U> ? U : never;
};

// ---------------------------------------------------------------------------
// Route Definition
// ---------------------------------------------------------------------------

export interface RouteDefinition<
  TPath extends string = string,
  TSearch extends Record<string, SearchParamDef> = Record<string, SearchParamDef>,
> {
  /** URL path pattern (e.g., '/users/:id'). Relative to parent route. */
  path: TPath;

  /** Component to render for this route. */
  component?: () => Node;

  /** Lazy-loaded component via dynamic import. */
  lazy?: () => Promise<{ default: (props: any) => Node | null }>;

  /** Child routes (nested under this route's outlet). */
  children?: RouteDefinition[];

  /** Search param schema for typed query string parsing. */
  search?: TSearch;

  /**
   * Navigation guard for this route (inherits to children). Runs on initial
   * load (unless `runInitialGuards: false`) and on every subsequent navigation.
   */
  guard?: RouteGuard;

  /** Arbitrary metadata (e.g., page title, layout hints, permissions). */
  meta?: Record<string, unknown>;

}

// ---------------------------------------------------------------------------
// Normalized Route (internal, after tree processing)
// ---------------------------------------------------------------------------

export interface NormalizedRoute {
  /** Module shared by preloading, outlets and route data hooks. */
  module?: Awaited<ReturnType<NonNullable<RouteDefinition['lazy']>>>;
  /** Full resolved path (e.g., '/users/:id/posts'). */
  fullPath: string;

  /** Path segments for matching. */
  segments: RouteSegment[];

  /** Compiled regex for matching. */
  regex: RegExp;

  /** Param names extracted from path. */
  paramNames: string[];

  /** Precompiled prefix regex for parent routes (fullPath). */
  prefixRegex?: RegExp;

  /** Param names for `prefixRegex`. */
  prefixParamNames?: string[];

  /** Precompiled exact regex for this route's own relative segments. */
  ownRegex?: RegExp;

  /** Param names for `ownRegex`. */
  ownParamNames?: string[];

  /** Precompiled prefix regex for this route's own relative segments (when it has children). */
  ownPrefixRegex?: RegExp;

  /** Param names for `ownPrefixRegex`. */
  ownPrefixParamNames?: string[];

  /** Component factory. */
  component?: () => Node;

  /** Lazy loader. */
  lazy?: () => Promise<{ default: (props: any) => Node | null }>;

  /** Search param schema. */
  search?: Record<string, SearchParamDef>;

  /** Guard. */
  guard?: RouteGuard;

  /** Meta. */
  meta: Record<string, unknown>;

  /** Children (normalized). */
  children: NormalizedRoute[];

  /** Reference to parent (for building match chain). */
  parent: NormalizedRoute | null;
}

export interface RouteSegment {
  type: 'static' | 'param' | 'wildcard';
  value: string; // static text or param name
}

// ---------------------------------------------------------------------------
// Matched Route
// ---------------------------------------------------------------------------

export interface MatchedRoute {
  /** Full matched path. */
  path: string;

  /** Extracted path params. */
  params: Record<string, string>;

  /** Parsed search params. */
  searchParams: Record<string, unknown>;

  /** Route metadata (merged from all matched ancestors). */
  meta: Record<string, unknown>;

  /** Hash fragment (without #). */
  hash: string;

  /** Chain of matched routes from root to leaf (for nested outlets). */
  matches: RouteMatch[];
}

export interface RouteMatch {
  route: NormalizedRoute;
  params: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

export type GuardResult =
  | void       // allow
  | true       // allow (explicit)
  | false      // block
  | string     // redirect to path
  | NavigateTarget; // redirect to structured target

export type RouteGuard = (
  to: MatchedRoute,
  from: MatchedRoute | null,
  signal: AbortSignal,
) => GuardResult | Promise<GuardResult>;

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

export type NavigateTarget<P extends string = string> = string | {
  path: P;
  params?: [ExtractParams<P>] extends [never]
    ? Record<string, string | number>
    : { [K in ExtractParams<P>]: string | number };
  search?: Record<string, unknown>;
  hash?: string;
};

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
  scroll?: boolean | { x: number; y: number };
}

export type NavigationStatus = 'committed' | 'blocked' | 'aborted' | 'redirected';

export interface NavigationResult {
  status: NavigationStatus;
}

export interface SearchParamsOptions {
  /**
   * Replace the current history entry (`true`, default) or push a new entry
   * (`false`, so the browser Back button restores the previous query state).
   */
  replace?: boolean;
}

export type SetSearchParams<T extends Record<string, unknown> = Record<string, unknown>> = (
  updater: Partial<T> | ((prev: T) => T),
  options?: SearchParamsOptions,
) => void;

// ---------------------------------------------------------------------------
// Scroll Behavior
// ---------------------------------------------------------------------------

export type ScrollBehaviorOption = 'auto' | 'smooth' | {
  behavior?: ScrollBehavior;
  /** CSS selectors for nested scrollable containers to save/restore. */
  selectors?: string[];
};

// ---------------------------------------------------------------------------
// Router Options
// ---------------------------------------------------------------------------

export interface RouterOptions {
  routes: readonly RouteDefinition[];
  /**
   * History mode string, or a pre-built `HistoryAdapter` (used by
   * `createTestRouter` to seed an in-memory history at a specific path).
   */
  history?: 'browser' | 'hash' | 'memory' | HistoryAdapter;
  base?: string;
  scrollBehavior?: ScrollBehaviorOption | false;
  notFound?: () => Node;
  /**
   * Guards run before the route-level ones on every navigation (and on the
   * initial URL unless `runInitialGuards: false`).
   */
  beforeNavigate?: RouteGuard | RouteGuard[];
  /**
   * Whether to run `beforeNavigate` and matched route `guard`s for the
   * initial URL on router startup. Default: `true`.
   */
  runInitialGuards?: boolean;
  /**
   * Called once the new route is committed, without waiting for lazy modules
   * or async `prepare` work. Not called for the initial route or for
   * `setSearchParams()`.
   */
  afterNavigate?: ((to: MatchedRoute, from: MatchedRoute | null) => void) | Array<(to: MatchedRoute, from: MatchedRoute | null) => void>;
  /**
   * Shown while a route's lazy module or `prepare` work is pending. When set,
   * it also replaces the current page while that page revalidates, which
   * remounts it.
   */
  lazyFallback?: () => Node;
  /** Render a recoverable import or data failure. */
  errorFallback?: (error: Error, retry: () => void) => Node;
  /** Run after imports, before rendering a new page. */
  prepare?: (context: RoutePreparation) => void | Promise<void>;
}

export interface ResolvedTarget {
  /** Display URL for an anchor. */
  href: string;
  /** Base-relative destination including search and hash. */
  path: string;
  pathname: string;
  search: string;
  hash: string;
  external: boolean;
}

export interface RoutePreparation {
  /** Page request URL, including base and query but excluding fragment. */
  requestUrl: string;
  route: MatchedRoute;
  location: HistoryLocation;
  signal: AbortSignal;
  initial: boolean;
}

// ---------------------------------------------------------------------------
// Router Instance
// ---------------------------------------------------------------------------

export interface Router {
  readonly base: string;
  /** Last accepted history entry, even during a guarded back/forward move. */
  location: ReadSignal<HistoryLocation>;
  requestUrl: ReadSignal<string>;
  resolve(to: NavigateTarget): ResolvedTarget;
  preload(to: NavigateTarget): Promise<void>;
  registerGuard(guard: RouteGuard): () => void;
  readonly views: Pick<RouterOptions, 'notFound' | 'lazyFallback' | 'errorFallback'>;
  /** Committed route is importing modules or loading data. */
  pending: ReadSignal<boolean>;
  navigationError: ReadSignal<Error | null>;
  retry(): void;
  /** Settles when the current preparation finishes or is superseded. */
  whenReady(): Promise<void>;
  /** Current matched route (reactive). */
  route: ReadSignal<MatchedRoute>;

  /** Current path params (reactive). */
  params: ReadSignal<Record<string, string>>;

  /** Current parsed search params (reactive). */
  searchParams: ReadSignal<Record<string, unknown>>;

  /** Current pathname (reactive). */
  path: ReadSignal<string>;

  /** Current hash without # (reactive). */
  hash: ReadSignal<string>;

  /** Whether a navigation is in progress (reactive). */
  isNavigating: ReadSignal<boolean>;

  /** Navigate to a new route. Resolves with the navigation outcome. */
  navigate<P extends string = string>(
    to: NavigateTarget<P>,
    options?: NavigateOptions,
  ): Promise<NavigationResult>;

  /** Go back in history. */
  back(): void;

  /** Go forward in history. */
  forward(): void;

  /** Go delta steps in history. */
  go(delta: number): void;

  /**
   * Update the current URL's search params. Skips guards but re-runs `prepare`.
   * An object is merged into the current params; a function's result replaces
   * them. Only keys in the leaf route's `search` schema are written to the URL.
   * Replaces the history entry by default; pass `{ replace: false }` to push.
   */
  setSearchParams: SetSearchParams<Record<string, unknown>>;

  /** Dispose the router and all listeners. */
  dispose(): void;
}

// ---------------------------------------------------------------------------
// History Adapter
// ---------------------------------------------------------------------------

export interface HistoryAdapter {
  readonly location: HistoryLocation;
  push(path: string, state?: unknown): void;
  replace(path: string, state?: unknown): void;
  go(delta: number): void;
  listen(callback: (location: HistoryLocation) => void): () => void;
  dispose(): void;
}

export interface HistoryLocation {
  pathname: string;
  search: string;
  hash: string;
  state: unknown;
  key: string;
  /**
   * Position in the session history stack. Lets the router undo a
   * back/forward move that a guard blocks (`go(previous - index)`).
   * Custom adapters may omit it; blocked pops then can't be reverted.
   */
  index?: number;
}
