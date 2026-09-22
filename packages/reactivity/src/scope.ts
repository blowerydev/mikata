/**
 * Reactive scopes for automatic disposal.
 *
 * Every component gets its own scope. When a component is removed,
 * its scope is disposed, cleaning up all effects and child scopes.
 */

import { notifyOnCleanupCalled } from './leak-detector';

declare const __DEV__: boolean;

export interface Disposable {
  _dispose(): void;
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
   * Owned effects and child scopes, in creation order. A child scope that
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
   * descendant (see `handleError`). Set by error boundaries.
   */
  errorHandler: ((error: unknown) => void) | null = null;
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
    if (node instanceof Scope) node._index = this.children.length;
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

    let failed = false;
    let firstError: unknown;

    const children = this.children;
    this.children = EMPTY_CHILDREN;
    this._holes = 0;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!child) continue;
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

    if (this.parent && !this.parent.disposed) {
      this.parent._detach(this);
    }
    this.parent = null;
    this.errorHandler = null;

    if (failed) throw firstError;
  }

  /** Remove a child scope that disposed on its own. */
  _detach(child: Scope): void {
    const children = this.children;
    const index = child._index;
    if (index < 0 || children[index] !== child) return;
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
      if (child instanceof Scope) child._index = write;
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
    const handler = current.disposed ? null : current.errorHandler;
    if (handler) {
      try {
        handler(pending);
        return;
      } catch (next) {
        pending = next;
      }
    }
    current = current.parent;
  }
  throw pending;
}

let currentScope: Scope | null = null;

export function getCurrentScope(): Scope | null {
  return currentScope;
}

export function setCurrentScope(scope: Scope | null): Scope | null {
  const prev = currentScope;
  currentScope = scope;
  return prev;
}

/**
 * Create a new reactive scope. All effects and child scopes created
 * inside `fn` will be owned by the new scope.
 */
export function createScope(fn: () => void): Scope {
  const scope = new Scope(currentScope);
  const prev = currentScope;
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
 * Create a scope only if work inside actually registers disposable state.
 *
 * Runtime control-flow helpers use this for branches that are often just
 * static DOM. Descendant effects/scopes still see a real current scope while
 * rendering; if nothing subscribes or registers cleanup, we avoid linking an
 * empty scope into the owner tree and disposal becomes a no-op.
 */
export function createLazyScope(fn: () => void): Scope | null {
  const parent = currentScope;
  const scope = new Scope(parent, false);
  const prev = currentScope;
  currentScope = scope;
  try {
    fn();
  } catch (err) {
    currentScope = prev;
    disposeQuietly(scope);
    throw err;
  } finally {
    currentScope = prev;
  }

  if (
    scope.children.length === 0 &&
    scope.cleanups.length === 0 &&
    scope.contexts === null &&
    scope.errorHandler === null
  ) {
    scope.parent = null;
    return null;
  }

  if (parent && !parent.disposed) parent.addChild(scope);
  return scope;
}

/**
 * Register a cleanup function on the current scope.
 * Called when the scope is disposed (e.g., component unmounted).
 */
export function onCleanup(fn: () => void): void {
  if (currentScope) {
    currentScope.addCleanup(fn);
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
