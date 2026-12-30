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
      // Children match the remaining path by their own relative segments;
      // their stored regex covers the full path.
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
  if (child.children.length > 0) {
    // Child is also a parent - match as prefix using precompiled regex.
    let prefixRegex = child.ownPrefixRegex;
    let prefixParamNames = child.ownPrefixParamNames;
    if (!prefixRegex || !prefixParamNames) {
      const compiled = compileSegments(child.segments, { prefix: true });
      prefixRegex = child.ownPrefixRegex = compiled.regex;
      prefixParamNames = child.ownPrefixParamNames = compiled.paramNames;
    }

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
    if (child.component || child.lazy) {
      let exactRegex = child.ownRegex;
      let exactParamNames = child.ownParamNames;
      if (!exactRegex || !exactParamNames) {
        const compiled = compileSegments(child.segments);
        exactRegex = child.ownRegex = compiled.regex;
        exactParamNames = child.ownParamNames = compiled.paramNames;
      }
      const exactMatch = exactRegex.exec(remaining);
      if (exactMatch) {
        const exactParams: Record<string, string> = {};
        if (!decodeParams(exactParamNames, exactMatch, exactParams)) return null;
        return [{ route: child, params: exactParams }];
      }
    }

    return null;
  }

  // Leaf child: exact match against remaining path using precompiled regex.
  let regex = child.ownRegex;
  let paramNames = child.ownParamNames;
  if (!regex || !paramNames) {
    const compiled = compileSegments(child.segments);
    regex = child.ownRegex = compiled.regex;
    paramNames = child.ownParamNames = compiled.paramNames;
  }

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
  // For root path routes, everything is remaining
  if (route.fullPath === '/' || route.fullPath === '') {
    if (!pathname.startsWith('/')) return null;
    return { params: {}, remaining: pathname };
  }

  let regex = route.prefixRegex;
  let paramNames = route.prefixParamNames;
  if (!regex || !paramNames) {
    const compiled = compilePattern(route.fullPath, { prefix: true });
    regex = route.prefixRegex = compiled.regex;
    paramNames = route.prefixParamNames = compiled.paramNames;
  }

  const match = regex.exec(pathname);
  if (!match) return null;

  const params: Record<string, string> = {};
  if (!decodeParams(paramNames, match, params)) return null;

  const matched = match[0];
  const remaining = pathname.slice(matched.length) || '/';

  return { params, remaining };
}
