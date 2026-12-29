/**
 * Context - provide/inject pattern for passing data through
 * the component tree without prop drilling.
 */

import { getCurrentScope } from '@mikata/reactivity';

export interface Context<T> {
  readonly id: symbol;
  readonly defaultValue: T | undefined;
  readonly hasDefault: boolean;
}

/**
 * Create a context with an optional default value.
 *
 * Passing `undefined` explicitly (`createContext<User | undefined>(undefined)`)
 * registers `undefined` as the default so `inject()` returns `undefined`
 * instead of throwing when no provider is present.
 *
 * Usage:
 *   const ThemeContext = createContext<'light' | 'dark'>('light');
 *   const OptionalUser = createContext<User | undefined>(undefined);
 */
export function createContext<T>(): Context<T>;
export function createContext<T>(defaultValue: T): Context<T>;
export function createContext<T>(...args: [] | [T]): Context<T> {
  const hasDefault = args.length > 0;
  return {
    id: Symbol(__DEV__ ? 'mikata:context' : ''),
    defaultValue: hasDefault ? args[0] : undefined,
    hasDefault,
  };
}

/**
 * Provide a value for a context in the current component scope.
 * All descendant components can inject this value.
 *
 * Usage:
 *   provide(ThemeContext, 'dark');
 */
export function provide<T>(context: Context<T>, value: T): void {
  const scope = getCurrentScope();
  if (!scope) {
    throw new Error(
      '[mikata] provide() must be called inside a component setup function.'
    );
  }
  scope.setContext(context.id, value);
}

/**
 * Inject a value from the nearest ancestor that provides this context.
 * Falls back to `fallback` (when passed), then the context's default value,
 * or throws if neither is available.
 *
 * Usage:
 *   const theme = inject(ThemeContext); // 'dark'
 *   const maybeRouter = inject(RouterContext, null);
 */
export function inject<T>(context: Context<T>): T;
export function inject<T, F>(context: Context<T>, fallback: F): T | F;
export function inject<T, F = never>(context: Context<T>, ...args: [] | [F]): T | F {
  let scope = getCurrentScope();

  while (scope) {
    if (scope.hasContext(context.id)) {
      return scope.getContext(context.id) as T;
    }
    scope = scope.parent;
  }

  if (args.length > 0) {
    return args[0] as F;
  }

  if (context.hasDefault) {
    return context.defaultValue as T;
  }

  throw new Error(
    `[mikata] inject() called but no provider found for context. ` +
    `Make sure a parent component calls provide().`
  );
}
