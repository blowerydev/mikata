/**
 * URL pattern matching - matches a pathname against a route tree
 * and extracts path parameters.
 */

import type {
  NormalizedRoute,
  RouteMatch,
} from './types';
import { compilePattern, compileSegments, decodeParams, execPattern } from './pattern';

// ---------------------------------------------------------------------------
// Match a pathname against a single route (exact match)
// ---------------------------------------------------------------------------

export function matchPath(
  pathname: string,
  route: NormalizedRoute
): Record<string, string> | null {
  return execPattern(route, pathname);
}

// ---------------------------------------------------------------------------
// Match a pathname against the entire route tree.
// Returns the chain of matches from root to leaf, or null if no match.
//
// The key insight: parent routes are matched as PREFIXES of the pathname.
// The remaining unmatched portion is then matched against children using
// the children's OWN path (relative), not their fullPath.
// ---------------------------------------------------------------------------

export function matchRouteTree(
  pathname: string,
  routes: NormalizedRoute[]
): RouteMatch[] | null {
  for (const route of routes) {
    const result = matchRouteRecursive(pathname, route);
    if (result) return result;
  }
  return null;
}

function matchRouteRecursive(
  pathname: string,
  route: NormalizedRoute
): RouteMatch[] | null {
  if (route.children.length > 0) {
    // Parent route: match as prefix, then try children on remaining path
    const prefixMatch = matchAsPrefix(pathname, route);
    if (!prefixMatch) return null;

    const { params, remaining } = prefixMatch;

    // Try each child against the remaining path
    for (const child of route.children) {
      // Match child using its own compiled regex (which is based on fullPath)
      // but we need to match the remaining path using the child's relative path
      const childMatch = matchChildRoute(remaining, child);
      if (childMatch) {
        return [{ route, params }, ...childMatch];
      }
    }

    // If no child matched but this route has a component and the pathname matches exactly
    if (route.component || route.lazy) {
      const exactMatch = matchPath(pathname, route);
      if (exactMatch) {
        return [{ route, params: exactMatch }];
      }
    }

    return null;
  }

  // Leaf route: exact match
  const params = matchPath(pathname, route);
  if (!params) return null;
  return [{ route, params }];
}

/**
 * Match a child route against a remaining path.
 * Uses the child's own relative path for matching.
 */
function matchChildRoute(
  remaining: string,
  child: NormalizedRoute
): RouteMatch[] | null {
  // Get the child's own path segments (not fullPath - that includes parent prefix)
  const ownPath = child.segments;

  // Compile a regex from the child's own segments
  const { regex, paramNames } = compileSegments(ownPath);

  if (child.children.length > 0) {
    // Child is also a parent - match as prefix
    const { regex: prefixRegex, paramNames: prefixParamNames } = compileSegments(ownPath, { prefix: true });
    const prefixMatch = prefixRegex.exec(remaining);
    if (!prefixMatch) return null;

    const params: Record<string, string> = {};
    if (!decodeParams(prefixParamNames, prefixMatch, params)) return null;

    const matched = prefixMatch[0];
    const childRemaining = remaining.slice(matched.length) || '/';

    for (const grandchild of child.children) {
      const grandchildMatch = matchChildRoute(childRemaining, grandchild);
      if (grandchildMatch) {
        return [{ route: child, params }, ...grandchildMatch];
      }
    }

    // Check exact match on this child
    const exactMatch = regex.exec(remaining);
    if (exactMatch && (child.component || child.lazy)) {
      const exactParams: Record<string, string> = {};
      if (!decodeParams(paramNames, exactMatch, exactParams)) return null;
      return [{ route: child, params: exactParams }];
    }

    return null;
  }

  // Leaf child: exact match against remaining path
  const match = regex.exec(remaining);
  if (!match) return null;

  const params: Record<string, string> = {};
  if (!decodeParams(paramNames, match, params)) return null;
  return [{ route: child, params }];
}

/**
 * Match a route as a prefix of the pathname.
 */
function matchAsPrefix(
  pathname: string,
  route: NormalizedRoute
): { params: Record<string, string>; remaining: string } | null {
  const { regex, paramNames } = compilePattern(route.fullPath, { prefix: true });

  // For root path routes, everything is remaining
  if (route.fullPath === '/' || route.fullPath === '') {
    if (!pathname.startsWith('/')) return null;
    return { params: {}, remaining: pathname };
  }

  const match = regex.exec(pathname);
  if (!match) return null;

  const params: Record<string, string> = {};
  if (!decodeParams(paramNames, match, params)) return null;

  const matched = match[0];
  const remaining = pathname.slice(matched.length) || '/';

  return { params, remaining };
}
