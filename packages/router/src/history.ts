/**
 * History adapters - thin wrappers around the browser History API,
 * hash-based routing, and in-memory routing (for testing/SSR).
 */

import type { HistoryAdapter, HistoryLocation } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let keyCounter = 0;
function createKey(): string {
  return String(++keyCounter);
}

/**
 * Strip `base` from a pathname. Matches on a segment boundary so base
 * `/app` doesn't claim `/application`.
 */
function stripBase(base: string, pathname: string): string {
  if (!base) return pathname;
  if (pathname === base) return '/';
  if (pathname.startsWith(base + '/')) return pathname.slice(base.length);
  return pathname;
}

function parseLocation(base: string): HistoryLocation {
  const { pathname, search, hash } = window.location;
  return {
    pathname: stripBase(base, pathname),
    search,
    hash,
    state: window.history.state?._mikata_state ?? null,
    key: window.history.state?._mikata_key ?? createKey(),
    index: readIndex(),
  };
}

function readIndex(): number {
  const index = window.history.state?._mikata_idx;
  return typeof index === 'number' ? index : 0;
}

function wrapState(state: unknown, key: string, index: number): Record<string, unknown> {
  return { _mikata_state: state ?? null, _mikata_key: key, _mikata_idx: index };
}

// ---------------------------------------------------------------------------
// Browser History
// ---------------------------------------------------------------------------

export function createBrowserHistory(base = ''): HistoryAdapter {
  const listeners = new Set<(loc: HistoryLocation) => void>();
  let currentLocation = parseLocation(base);

  // Ensure initial state has a key
  if (!window.history.state?._mikata_key) {
    window.history.replaceState(
      wrapState(currentLocation.state, currentLocation.key, currentLocation.index ?? 0),
      ''
    );
  }

  function onPopState() {
    currentLocation = parseLocation(base);
    for (const fn of listeners) fn(currentLocation);
  }

  window.addEventListener('popstate', onPopState);

  return {
    get location() {
      return currentLocation;
    },

    push(path: string, state?: unknown) {
      const key = createKey();
      const index = (currentLocation.index ?? 0) + 1;
      const fullPath = base + path;
      window.history.pushState(wrapState(state, key, index), '', fullPath);
      const url = new URL(fullPath, window.location.origin);
      currentLocation = {
        pathname: stripBase(base, url.pathname),
        search: url.search,
        hash: url.hash,
        state: state ?? null,
        key,
        index,
      };
      for (const fn of listeners) fn(currentLocation);
    },

    replace(path: string, state?: unknown) {
      const key = currentLocation.key;
      const index = currentLocation.index ?? 0;
      const fullPath = base + path;
      window.history.replaceState(wrapState(state, key, index), '', fullPath);
      const url = new URL(fullPath, window.location.origin);
      currentLocation = {
        pathname: stripBase(base, url.pathname),
        search: url.search,
        hash: url.hash,
        state: state ?? null,
        key,
        index,
      };
      for (const fn of listeners) fn(currentLocation);
    },

    go(delta: number) {
      window.history.go(delta);
    },

    listen(callback: (loc: HistoryLocation) => void) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },

    dispose() {
      listeners.clear();
      window.removeEventListener('popstate', onPopState);
    },
  };
}

// ---------------------------------------------------------------------------
// Hash History
// ---------------------------------------------------------------------------

export function createHashHistory(): HistoryAdapter {
  const listeners = new Set<(loc: HistoryLocation) => void>();

  function getLocation(): HistoryLocation {
    const hash = window.location.hash.slice(1) || '/';
    const [pathAndSearch, fragment] = hash.split('#');
    const [pathname, search] = (pathAndSearch || '/').split('?');
    return {
      pathname: pathname || '/',
      search: search ? `?${search}` : '',
      hash: fragment ? `#${fragment}` : '',
      state: window.history.state?._mikata_state ?? null,
      key: window.history.state?._mikata_key ?? createKey(),
      index: readIndex(),
    };
  }

  let currentLocation = getLocation();

  function onHashChange() {
    currentLocation = getLocation();
    for (const fn of listeners) fn(currentLocation);
  }

  window.addEventListener('hashchange', onHashChange);

  return {
    get location() {
      return currentLocation;
    },

    push(path: string, state?: unknown) {
      const key = createKey();
      const index = (currentLocation.index ?? 0) + 1;
      window.history.pushState(wrapState(state, key, index), '', `#${path}`);
      currentLocation = getLocation();
      currentLocation.key = key;
      currentLocation.state = state ?? null;
      for (const fn of listeners) fn(currentLocation);
    },

    replace(path: string, state?: unknown) {
      const key = currentLocation.key;
      const index = currentLocation.index ?? 0;
      window.history.replaceState(wrapState(state, key, index), '', `#${path}`);
      currentLocation = getLocation();
      currentLocation.key = key;
      currentLocation.state = state ?? null;
      for (const fn of listeners) fn(currentLocation);
    },

    go(delta: number) {
      window.history.go(delta);
    },

    listen(callback: (loc: HistoryLocation) => void) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },

    dispose() {
      listeners.clear();
      window.removeEventListener('hashchange', onHashChange);
    },
  };
}

// ---------------------------------------------------------------------------
// Memory History (for testing and SSR)
// ---------------------------------------------------------------------------

export function createMemoryHistory(initialPath = '/'): HistoryAdapter {
  const listeners = new Set<(loc: HistoryLocation) => void>();

  interface Entry {
    location: HistoryLocation;
  }

  function makeLocation(path: string, state: unknown, at: number): HistoryLocation {
    const [pathAndSearch, hash] = path.split('#');
    const [pathname, search] = (pathAndSearch || '/').split('?');
    return {
      pathname: pathname || '/',
      search: search ? `?${search}` : '',
      hash: hash ? `#${hash}` : '',
      state: state ?? null,
      key: createKey(),
      index: at,
    };
  }

  const entries: Entry[] = [{ location: makeLocation(initialPath, undefined, 0) }];
  let index = 0;

  return {
    get location() {
      return entries[index].location;
    },

    push(path: string, state?: unknown) {
      // Remove forward entries
      entries.splice(index + 1);
      const location = makeLocation(path, state, index + 1);
      entries.push({ location });
      index = entries.length - 1;
      for (const fn of listeners) fn(location);
    },

    replace(path: string, state?: unknown) {
      const location = makeLocation(path, state, index);
      location.key = entries[index].location.key;
      entries[index] = { location };
      for (const fn of listeners) fn(location);
    },

    go(delta: number) {
      const newIndex = Math.max(0, Math.min(entries.length - 1, index + delta));
      if (newIndex === index) return;
      index = newIndex;
      for (const fn of listeners) fn(entries[index].location);
    },

    listen(callback: (loc: HistoryLocation) => void) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },

    dispose() {
      listeners.clear();
    },
  };
}
