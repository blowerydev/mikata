/**
 * Route definition helpers - defineRoutes() for type inference
 * and route tree normalization for the matching engine.
 */

import type { RouteDefinition, NormalizedRoute } from './types';
import { parseSegments, compilePattern, compileSegments } from './pattern';
import { joinPaths } from './path';

// ---------------------------------------------------------------------------
// defineRoutes - identity function for type inference
// ---------------------------------------------------------------------------

/**
 * Define routes with full type inference for path params.
 * This is an identity function - it returns the same array,
 * but TypeScript infers literal path string types.
 *
 * Usage:
 *   const routes = defineRoutes([
 *     { path: '/', component: Home },
 *     { path: '/users/:id', lazy: () => import('./UserPage') },
 *   ]);
 */
export function defineRoutes<const T extends readonly RouteDefinition[]>(routes: T): T {
  return routes;
}

// ---------------------------------------------------------------------------
// Normalize route tree
// ---------------------------------------------------------------------------

/**
 * Normalize a route tree: resolve full paths, compile regexes,
 * and establish parent references.
 */
export function normalizeRoutes(
  routes: readonly RouteDefinition[],
  parentPath = '',
  parent: NormalizedRoute | null = null
): NormalizedRoute[] {
  return routes.map((route) => {
    const fullPath = joinPaths(parentPath, route.path);
    const segments = parseSegments(route.path);
    const own = compileSegments(segments);
    const full = parentPath ? compilePattern(fullPath) : own;
    const hasChildren = !!(route.children && route.children.length > 0);
    const ownPrefix = hasChildren ? compileSegments(segments, { prefix: true }) : undefined;
    const prefix = hasChildren
      ? parentPath
        ? compilePattern(fullPath, { prefix: true })
        : ownPrefix
      : undefined;

    const normalized: NormalizedRoute = {
      fullPath,
      segments,
      regex: full.regex,
      paramNames: full.paramNames,
      prefixRegex: prefix?.regex,
      prefixParamNames: prefix?.paramNames,
      ownRegex: own.regex,
      ownParamNames: own.paramNames,
      ownPrefixRegex: ownPrefix?.regex,
      ownPrefixParamNames: ownPrefix?.paramNames,
      component: route.component,
      lazy: route.lazy,
      search: route.search,
      guard: route.guard,
      meta: route.meta ?? {},
      children: [],
      parent,
    };

    if (route.children) {
      normalized.children = normalizeRoutes(route.children, fullPath, normalized);
    }

    return normalized;
  });
}

/**
 * Collect all guards from root to the matched route (for a match chain).
 */
export function collectGuards(matches: { route: NormalizedRoute }[]): NonNullable<NormalizedRoute['guard']>[] {
  const guards: NonNullable<NormalizedRoute['guard']>[] = [];
  for (const { route } of matches) {
    if (route.guard) {
      guards.push(route.guard);
    }
  }
  return guards;
}

/**
 * Merge metadata from all matched routes (parent values are overridden by child).
 */
export function mergeMeta(matches: { route: NormalizedRoute }[]): Record<string, unknown> {
  const meta: Record<string, unknown> = {};
  for (const { route } of matches) {
    Object.assign(meta, route.meta);
  }
  return meta;
}
