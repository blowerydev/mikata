export function joinPaths(parent: string, child: string): string {
  if (!child || child === '/') return parent || '/';
  if (!parent || parent === '/') {
    return child.startsWith('/') ? child : '/' + child;
  }
  const base = parent.endsWith('/') ? parent.slice(0, -1) : parent;
  const segment = child.startsWith('/') ? child : '/' + child;
  return base + segment;
}

/**
 * Substitute `:name` and `*` / `**` segments in a route pattern (a
 * wildcard takes `params['*']`). Matches whole segments, the same grammar
 * the matcher uses, so `:id` never touches `:idx`. Values are URL-encoded;
 * segments without a supplied value are left as-is.
 */
export function fillParams(path: string, params: Record<string, unknown>): string {
  return path
    .split('/')
    .map((segment) => {
      const isWildcard = segment === '*' || segment === '**';
      if (!isWildcard && !segment.startsWith(':')) return segment;
      const name = isWildcard ? '*' : segment.slice(1);
      return Object.prototype.hasOwnProperty.call(params, name)
        ? encodeURIComponent(String(params[name]))
        : segment;
    })
    .join('/');
}
