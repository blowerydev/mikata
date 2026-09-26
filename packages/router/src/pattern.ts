/**
 * Path-pattern grammar shared by the router and @mikata/kit (API routes,
 * SSR lazy-route preloading, prerendering): `/`-separated segments,
 * `:name` params, and `*` / `**` wildcards captured under the `*` key.
 */

import type { RouteSegment } from './types';

export interface CompiledPattern {
  regex: RegExp;
  paramNames: string[];
}

export interface CompileOptions {
  /**
   * Match the pattern as a leading run of whole segments instead of the
   * whole path: `/users` matches `/users` and `/users/1`, not `/usersx`.
   */
  prefix?: boolean;
}

export function parseSegments(path: string): RouteSegment[] {
  const parts = path.split('/').filter(Boolean);
  return parts.map((part) => {
    if (part === '*' || part === '**') {
      return { type: 'wildcard', value: 'wild' };
    }
    if (part.startsWith(':')) {
      return { type: 'param', value: part.slice(1) };
    }
    return { type: 'static', value: part };
  });
}

export function compileSegments(
  segments: readonly RouteSegment[],
  options: CompileOptions = {},
): CompiledPattern {
  const paramNames: string[] = [];
  let pattern = '^';

  for (const seg of segments) {
    if (seg.type === 'wildcard') {
      paramNames.push('*');
      pattern += '/(.+)';
    } else if (seg.type === 'param') {
      paramNames.push(seg.value);
      pattern += '/([^/]+)';
    } else {
      pattern += '/' + escapeRegex(seg.value);
    }
  }

  if (options.prefix) {
    pattern += '(?=/|$)';
  } else {
    // Match exact path or with trailing slash
    if (pattern === '^') pattern = '^/';
    pattern += '/?$';
  }

  return { regex: new RegExp(pattern), paramNames };
}

export function compilePattern(path: string, options?: CompileOptions): CompiledPattern {
  return compileSegments(parseSegments(path), options);
}

/**
 * Match `pathname` against a compiled pattern and return its decoded
 * params, or `null` when it doesn't match or a param has malformed
 * percent-encoding.
 */
export function execPattern(
  pattern: CompiledPattern,
  pathname: string,
): Record<string, string> | null {
  const match = pattern.regex.exec(pathname);
  if (!match) return null;
  const params: Record<string, string> = {};
  return decodeParams(pattern.paramNames, match, params) ? params : null;
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * `decodeURIComponent` wrapper that returns `null` on `URIError`.
 * Malformed percent-encoding in the URL (a stray `%` or `%G0` from a
 * crawler / fuzzer) would otherwise throw straight through the matcher
 * into framework-level 500 handling. Returning null lets the caller
 * treat the URL as no-match (the right answer: malformed input is a
 * 404, not a server error).
 */
function safeDecode(s: string): string | null {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

/**
 * Decode every captured group into `params`, returning `false` if any
 * group has invalid percent-encoding. Bails on the first failure so
 * routes with multiple params aren't half-populated.
 */
export function decodeParams(
  paramNames: readonly string[],
  match: RegExpExecArray,
  out: Record<string, string>,
): boolean {
  for (let i = 0; i < paramNames.length; i++) {
    const decoded = safeDecode(match[i + 1]);
    if (decoded === null) return false;
    out[paramNames[i]] = decoded;
  }
  return true;
}
