/**
 * Router hooks - convenience wrappers around inject(RouterContext).
 */

import { computed, onCleanup } from '@mikata/reactivity';
import { inject } from '@mikata/runtime';
import { RouterContext, OutletContext } from './outlet';
import { compilePattern } from './pattern';
import type {
  Router,
  RouteGuard,
  RouteMatch,
  ReadSignal,
  PathParams,
  SetSearchParams,
} from './types';

/**
 * Get the router instance from context.
 * Must be called inside a component that is a descendant of provideRouter().
 */
export function useRouter(): Router {
  return inject(RouterContext).router;
}

/**
 * Get the current route params as a reactive signal.
 *
 * Accepts either a path literal (`useParams<'/users/:id'>()` → `{ id: string }`)
 * or an explicit shape (`useParams<{ id: string }>()` → that shape). Defaults
 * to an open `Record<string, string>` when no generic is provided.
 */
export function useParams<T = Record<string, string>>(): ReadSignal<
  T extends string ? PathParams<T> : T
> {
  const router = useRouter();
  return router.params as unknown as ReadSignal<T extends string ? PathParams<T> : T>;
}

/**
 * Get the current search params as a reactive signal and a setter.
 *
 * Pass a schema type via `InferSearchSchema<typeof schema>` for typed reads:
 *   const schema = { tab: searchParam.string('home') };
 *   const [params] = useSearchParams<InferSearchSchema<typeof schema>>();
 */
export function useSearchParams<T extends Record<string, unknown> = Record<string, unknown>>(): [
  ReadSignal<T>,
  SetSearchParams<T>,
] {
  const router = useRouter();
  return [router.searchParams as ReadSignal<T>, router.setSearchParams as SetSearchParams<T>];
}

/**
 * Register a navigation guard scoped to the current component's lifetime.
 * Automatically removed when the component is disposed.
 *
 * Usage:
 *   function EditForm() {
 *     useGuard((to, from) => {
 *       if (isDirty()) return confirm('Leave?') ? true : false;
 *     });
 *   }
 */
export function useGuard(guard: RouteGuard): void {
  const { router } = inject(RouterContext);
  onCleanup(router.registerGuard(guard));
}

/**
 * Get the `RouteMatch` for the route owning the calling component.
 *
 * Inside a route component, this resolves to the match responsible for
 * rendering that component — not the leaf match — so nested layouts see
 * their own route, not their child's. At the top-level `App` (no outlet
 * parent), returns `null`.
 *
 * Implementation note: `provideChildContexts()` increments the outlet
 * depth before rendering the matched component, so a component at
 * injected depth `N` is the route at `matches[N - 1]`.
 */
export function useRoute(): ReadSignal<RouteMatch | null> {
  const router = useRouter();
  const { depth } = inject(OutletContext);
  return computed(() => {
    const idx = depth - 1;
    if (idx < 0) return null;
    return router.route().matches[idx] ?? null;
  });
}

/**
 * Reactive boolean: whether the current pathname equals `path` or is nested
 * under it. `path` may contain `:param` and `*` segments.
 *
 * Usage:
 *   const inUsers = useMatch('/users');
 *   effect(() => {
 *     if (inUsers()) console.log('In the users section');
 *   });
 */
export function useMatch(path: string | (() => string)): ReadSignal<boolean> {
  const router = useRouter();

  if (typeof path === 'string') {
    if (path === '/') return computed(() => router.path() === '/');
    const regex = compilePattern(path, { prefix: true }).regex;
    return computed(() => regex.test(router.path()));
  }

  let cachedTarget: string | undefined;
  let cachedRegex: RegExp | null = null;
  return computed(() => {
    const target = path();
    // Every path is under `/`, so it only matches itself.
    if (target === '/') return router.path() === '/';
    if (target !== cachedTarget) {
      cachedTarget = target;
      cachedRegex = compilePattern(target, { prefix: true }).regex;
    }
    return cachedRegex!.test(router.path());
  });
}
