/**
 * Reactive scopes for automatic disposal.
 *
 * Every component gets its own scope. When a component is removed,
 * its scope is disposed, cleaning up all effects and child scopes.
 */

import { notifyOnCleanupCalled } from './leak-detector';

export interface Disposable {
  _dispose(): void;
  /** Position in the owning scope's `children`, for O(1) detach. */
  _index?: number;
}

let nextScopeId = 1;

type ScopeChild = Disposable | Scope;

const EMPTY_CHILDREN: (ScopeChild | null)[] = [];
const EMPTY_CLEANUPS: (() => void)[] = [];

/** Detached child slots tolerated before `children` is compacted. */
const MIN_HOLES_BEFORE_COMPACT = 16;

export class Scope {
  /** Unique numeric ID for devtools. */
  id: number;
  /**
   * Optional label (e.g., the component name) for devtools. Set by
   * `_createComponent` for every component scope so signals/effects
   * created inside can be attributed back to their owning component.
   */
  label?: string;
  /**
   * Owned effects and child scopes, in creation order. A child that
   * disposes on its own leaves a `null` hole (O(1) detach instead of
   * `indexOf` + `splice`); holes are compacted once they dominate.
   */
  children: (ScopeChild | null)[] = EMPTY_CHILDREN;
  cleanups: (() => void)[] = EMPTY_CLEANUPS;
  parent: Scope | null;
  disposed = false;
  /**
   * Per-scope provide/inject map. Lazily allocated — most scopes never
   * call `provide()`, so defer the Map construction until first write.
   * Reads go through `getContext`/`hasContext` to avoid allocating.
   */
  contexts: Map<symbol, unknown> | null = null;
  /**
   * Receives errors thrown by effects owned by this scope or any
   * descendant (see `handleError`). Set by error boundaries or chained
   * via `onError()`.
   */
  errorHandler: ((error: unknown) => void) | null = null;
  /** Additional handlers registered via `onError()`, tried newest-first. */
  errorHandlers: Array<(error: unknown) => void> | null = null;
  /** Position in `parent.children`, for O(1) detach. */
  _index = -1;
  private _holes = 0;

  constructor(parent: Scope | null, attach = true) {
    this.id = nextScopeId++;
    this.parent = parent;
    if (attach) parent?.addChild(this);
  }

  addChild(node: ScopeChild): void {
    if (this.children === EMPTY_CHILDREN) this.children = [];
    node._index = this.children.length;
    this.children.push(node);
  }

  addCleanup(fn: () => void): void {
    if (this.cleanups === EMPTY_CLEANUPS) this.cleanups = [];
    this.cleanups.push(fn);
  }

  setContext(key: symbol, value: unknown): void {
    (this.contexts ??= new Map()).set(key, value);
  }

  getContext(key: symbol): unknown {
    return this.contexts?.get(key);
  }

  hasContext(key: symbol): boolean {
    return this.contexts?.has(key) ?? false;
  }

  /**
   * Dispose children (depth-first), then run cleanups. Every child and
   * cleanup runs even if an earlier one throws; the first error is
   * rethrown once teardown is complete.
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    let error: { value: unknown } | null = null;
    try {
      this._teardown();
    } catch (err) {
      error = { value: err };
    }

    if (this.parent && !this.parent.disposed) {
      this.parent._detach(this);
    }
    this.parent = null;
    this.errorHandler = null;
    this.errorHandlers = null;

    if (error) throw error.value;
  }

  /**
   * Dispose children and run cleanups but keep the scope usable. Effects
   * call this before each re-run so everything the previous run created
   * (nested effects, child scopes, `onCleanup` callbacks) is torn down.
   * Contexts and the error handler are kept.
   */
  reset(): void {
    if (this.children.length === 0 && this.cleanups.length === 0) return;
    this._teardown();
  }

  private _teardown(): void {
    let failed = false;
    let firstError: unknown;

    const children = this.children;
    this.children = EMPTY_CHILDREN;
    this._holes = 0;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!child) continue;
      child._index = -1;
      try {
        if (child instanceof Scope) child.dispose();
        else child._dispose();
      } catch (err) {
        if (!failed) {
          failed = true;
          firstError = err;
        }
      }
    }

    const cleanups = this.cleanups;
    this.cleanups = EMPTY_CLEANUPS;
    for (let i = 0; i < cleanups.length; i++) {
      try {
        cleanups[i]!();
      } catch (err) {
        if (!failed) {
          failed = true;
          firstError = err;
        }
      }
    }

    if (failed) throw firstError;
  }

  /** Remove a child (scope or effect) that disposed on its own. */
  _detach(child: ScopeChild): void {
    const children = this.children;
    const index = child._index;
    if (index === undefined || index < 0 || children[index] !== child) return;
    children[index] = null;
    child._index = -1;
    this._holes++;
    if (
      this._holes >= MIN_HOLES_BEFORE_COMPACT &&
      this._holes * 2 >= children.length
    ) {
      this._compact();
    }
  }

  private _compact(): void {
    const children = this.children;
    let write = 0;
    for (let read = 0; read < children.length; read++) {
      const child = children[read];
      if (!child) continue;
      child._index = write;
      children[write++] = child;
    }
    children.length = write;
    this._holes = 0;
  }
}

/**
 * Route an error to the nearest error handler, starting at `scope` and
 * walking up through its ancestors. A handler that throws passes its own
 * error further up. Throws the (possibly replaced) error when no handler
 * takes it.
 */
export function handleError(scope: Scope | null, error: unknown): void {
  let current = scope;
  let pending = error;
  while (current) {
    if (!current.disposed) {
      const handlers = current.errorHandlers;
      if (handlers && handlers.length > 0) {
        for (let i = handlers.length - 1; i >= 0; i--) {
          try {
            handlers[i]!(pending);
            return;
          } catch (next) {
            pending = next;
          }
        }
      }
      const handler = current.errorHandler;
      if (handler) {
        try {
          handler(pending);
          return;
        } catch (next) {
          pending = next;
        }
      }
    }
    current = current.parent;
  }
  throw pending;
}

/**
 * Register an error handler on the current reactive scope.
 *
 * Catches errors thrown by effects owned by this scope or any descendant
 * scope. Multiple `onError` handlers on the same scope are tried in
 * reverse registration order; rethrowing inside a handler forwards the
 * error to the next handler or ancestor scope.
 */
export function onError(handler: (error: unknown) => void): void {
  const scope = resolveCurrentScope();
  if (scope) {
    (scope.errorHandlers ??= []).push(handler);
  } else if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.warn(
      '[mikata] onError() was called outside a reactive scope. ' +
      'The handler will not run; call it during component setup, effect(), or createScope().'
    );
  }
}

let currentScope: Scope | null = null;

/**
 * An effect whose run scope is allocated on demand. Most effect bodies
 * (DOM bindings) never create effects, scopes or cleanups, so the scope
 * that collects them is only materialized when one is registered.
 */
export interface RunScopeHost {
  _owner: Scope | null;
  _runScope: Scope | null;
  /** Enclosing pending host when lazy scopes/effects nest before materializing. */
  _parentHost?: RunScopeHost | null;
}

/** Set while an effect body or lazy scope runs and its scope is not yet needed. */
let pendingRun: RunScopeHost | null = null;

/** Saved current-scope state; see `enterRunScope`. */
export type ScopeState = Scope | RunScopeHost | null;

function resolveHost(host: RunScopeHost): Scope {
  if (!host._runScope) {
    const owner = host._parentHost ? resolveHost(host._parentHost) : host._owner;
    host._runScope = new Scope(owner, false);
  }
  return host._runScope;
}

function resolveCurrentScope(): Scope | null {
  const host = pendingRun;
  if (host) {
    pendingRun = null;
    // Not attached to the owner: the effect or createLazyScope owns it.
    currentScope = resolveHost(host);
  }
  return currentScope;
}

export function getCurrentScope(): Scope | null {
  return resolveCurrentScope();
}

export function setCurrentScope(scope: Scope | null): Scope | null {
  const prev = resolveCurrentScope();
  currentScope = scope;
  return prev;
}

/**
 * Make `host`'s run scope current for an effect body. Returns the
 * previous state for `restoreScopeState`.
 */
export function enterRunScope(host: RunScopeHost): ScopeState {
  const prev: ScopeState = pendingRun ?? currentScope;
  if (host._runScope) {
    pendingRun = null;
    currentScope = host._runScope;
  } else {
    pendingRun = host;
  }
  return prev;
}

export function restoreScopeState(prev: ScopeState): void {
  if (prev === null || prev instanceof Scope) {
    pendingRun = null;
    currentScope = prev;
  } else {
    pendingRun = prev;
  }
}

/**
 * Run `fn` with `owner` as the current scope. Work that must outlive the
 * current effect run (list rows, retained branches) is created under the
 * scope that owns the effect this way, instead of under the run scope
 * that the effect's next run resets.
 */
export function runWithOwner<T>(owner: Scope | null, fn: () => T): T {
  const prev: ScopeState = pendingRun ?? currentScope;
  pendingRun = null;
  currentScope = owner;
  try {
    return fn();
  } finally {
    restoreScopeState(prev);
  }
}

/**
 * Create a new reactive scope. All effects and child scopes created
 * inside `fn` will be owned by the new scope.
 */
export function createScope(fn: () => void): Scope {
  const prev = resolveCurrentScope();
  const scope = new Scope(prev);
  currentScope = scope;
  try {
    fn();
  } catch (err) {
    // The caller never receives a scope that failed to set up, so tear
    // down whatever effects it created before the throw instead of
    // leaving them subscribed until the parent disposes.
    currentScope = prev;
    disposeQuietly(scope);
    throw err;
  } finally {
    currentScope = prev;
  }
  return scope;
}

function disposeQuietly(scope: Scope): void {
  try {
    scope.dispose();
  } catch {
    // The setup error is the one worth surfacing.
  }
}

/**
 * Create a new reactive root scope and return the callback's value directly.
 *
 * Unlike `createScope()`, the callback receives a `dispose` function and
 * returns a value, avoiding `let result!; const scope = createScope(...)`.
 * The root is detached from any enclosing scope so its lifetime is
 * controlled solely by `dispose`.
 */
export function createRoot<T>(fn: (dispose: () => void) => T): T {
  const prev = resolveCurrentScope();
  const scope = new Scope(null, false);
  currentScope = scope;
  const dispose = () => scope.dispose();
  try {
    return fn(dispose);
  } catch (err) {
    currentScope = prev;
    disposeQuietly(scope);
    throw err;
  } finally {
    currentScope = prev;
  }
}

const lazyHostPool: RunScopeHost[] = [];
let lazyHostDepth = 0;

/**
 * Create a scope only if work inside actually registers disposable state.
 *
 * Runtime control-flow helpers use this for branches that are often just
 * static DOM. Scope allocation itself is deferred until something inside
 * `fn` actually requests the current scope (e.g. an effect, `onCleanup`,
 * or `provide`), so completely static rows and branches allocate zero
 * `Scope` objects.
 */
export function createLazyScope(fn: () => void): Scope | null {
  const prev: ScopeState = pendingRun ?? currentScope;
  let host = lazyHostPool[lazyHostDepth];
  if (!host) {
    host = { _owner: null, _runScope: null, _parentHost: null };
    lazyHostPool[lazyHostDepth] = host;
  }
  lazyHostDepth++;
  if (prev === null || prev instanceof Scope) {
    host._owner = prev;
    host._parentHost = null;
  } else {
    host._owner = null;
    host._parentHost = prev;
  }
  host._runScope = null;
  pendingRun = host;

  try {
    fn();
  } catch (err) {
    const materialized = host._runScope as Scope | null;
    host._owner = null;
    host._parentHost = null;
    host._runScope = null;
    lazyHostDepth--;
    restoreScopeState(prev);
    if (materialized) disposeQuietly(materialized);
    throw err;
  }

  const scope = host._runScope as Scope | null;
  host._owner = null;
  host._parentHost = null;
  host._runScope = null;
  lazyHostDepth--;
  restoreScopeState(prev);

  if (!scope) return null;

  if (
    scope.children.length === 0 &&
    scope.cleanups.length === 0 &&
    scope.contexts === null &&
    scope.errorHandler === null &&
    scope.errorHandlers === null
  ) {
    scope.parent = null;
    return null;
  }

  const parent = scope.parent;
  if (parent && !parent.disposed) parent.addChild(scope);
  return scope;
}

/**
 * Register a cleanup function on the current scope.
 * Called when the scope is disposed (e.g., component unmounted). Inside
 * an effect body it runs before the effect's next run and on disposal.
 */
export function onCleanup(fn: () => void): void {
  const scope = resolveCurrentScope();
  if (scope) {
    scope.addCleanup(fn);
  } else if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.warn(
      '[mikata] onCleanup() was called outside a reactive scope. ' +
      'The cleanup will not run; call it during component setup, effect(), or createScope().'
    );
  }
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    notifyOnCleanupCalled();
  }
}
