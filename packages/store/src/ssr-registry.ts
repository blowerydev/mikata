/**
 * SSR query registry.
 *
 * During server rendering, `createQuery` registers its `refetch()` promise
 * and a stable serialisation key with the active registry. `@mikata/server`
 * wraps a render in `beginCollect()` / `collectAll()` / `endCollect()` to
 * await every fetch, then serialises the collected data into a state payload
 * the client re-hydrates from.
 */

interface QueryEntry {
  key: string;
  /** Fires the underlying fetch and resolves to the data (or undefined). */
  refetch: () => Promise<unknown>;
  /** Populated by `collectAll()` once the refetch settles. */
  data: unknown;
  resolved: boolean;
  /**
   * Later registrants of the same key. Only the first registrant fetches;
   * the rest receive its result so every instance renders the data (the
   * client hydrates them all from the one payload slot).
   */
  followers: Array<(data: unknown) => void>;
}

export interface SSRQueryRegistry {
  entries: Map<string, QueryEntry>;
  /** Registered queries that collectAll has not started fetching yet. */
  pending: Set<QueryEntry>;
}

let active: SSRQueryRegistry | null = null;
let registryStoreGetter: (() => SSRQueryRegistry | null | undefined) | null = null;

function getActiveRegistry(): SSRQueryRegistry | null {
  const scoped = registryStoreGetter?.();
  return scoped !== undefined ? scoped : active;
}

export function createSSRRegistry(): SSRQueryRegistry {
  return { entries: new Map(), pending: new Set() };
}

export function _setSSRRegistryStore(
  getter: (() => SSRQueryRegistry | null | undefined) | null,
): void {
  registryStoreGetter = getter;
}

export function beginCollect(): void {
  active = createSSRRegistry();
}

export function endCollect(): void {
  active = null;
}

export function hasPendingSSRQueries(): boolean {
  const reg = getActiveRegistry();
  return !!reg && reg.pending.size > 0;
}

/**
 * Register a query with the current SSR registry. Returns its serialised
 * key, or null when no collection is active. If the key is already
 * registered, `follow` receives the first registrant's result and `refetch`
 * is not called.
 *
 * `serialiseKey` is the reactive key passed to `createQuery({ key })` — the
 * registry stringifies it deterministically so two queries with the same
 * logical cache key collapse to one payload slot.
 */
export function registerSSRQuery(
  serialiseKey: unknown,
  refetch: () => Promise<unknown>,
  follow?: (data: unknown) => void,
): string | null {
  const reg = getActiveRegistry();
  if (!reg) return null;
  const key = stableStringify(serialiseKey);
  const entry = reg.entries.get(key);
  if (!entry) {
    const created: QueryEntry = {
      key,
      refetch,
      data: undefined,
      resolved: false,
      followers: [],
    };
    reg.entries.set(key, created);
    reg.pending.add(created);
  } else if (follow) {
    if (entry.resolved) follow(entry.data);
    else entry.followers.push(follow);
  }
  return key;
}

/**
 * Await every registered query, including ones spawned transitively inside
 * resolved `.then()` callbacks. Loops until the pending set stays empty
 * across a wave — the user-visible contract is "SSR awaits the data graph".
 *
 * A `maxWaves` guard (default 10) prevents pathological infinite cascades
 * in buggy user code.
 */
export async function collectAll(
  maxWaves = 10,
  onSettled?: (remaining: number) => void,
): Promise<Record<string, unknown>> {
  const reg = getActiveRegistry();
  if (!reg) return {};
  let waves = 0;
  while (reg.pending.size > 0) {
    if (waves++ >= maxWaves) {
      if (typeof console !== 'undefined') {
        console.warn(
          `[mikata] SSR query collection hit ${maxWaves} waves; bailing out. ` +
          `This usually means queries are being created in a loop during render.`,
        );
      }
      break;
    }
    const wave = [...reg.pending];
    reg.pending.clear();
    let inFlight = wave.length;
    await Promise.all(
      wave.map(async (entry) => {
        try {
          entry.data = await entry.refetch();
        } catch {
          entry.data = undefined;
        }
        entry.resolved = true;
        const followers = entry.followers;
        entry.followers = [];
        for (const follow of followers) follow(entry.data);
        inFlight--;
        if (onSettled) onSettled(inFlight + reg.pending.size);
      }),
    );
  }
  const out: Record<string, unknown> = {};
  for (const [k, entry] of reg.entries) out[k] = entry.data;
  return out;
}

/**
 * Deterministic JSON stringify: sorts object keys so `{a:1,b:2}` and
 * `{b:2,a:1}` serialise identically. Maps and Sets serialise by their contents,
 * whatever the insertion order, and objects with a `toJSON` method (such as
 * Date) by its result.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    let allPrimitive = true;
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (item !== null && typeof item === 'object') {
        allPrimitive = false;
        break;
      }
    }
    if (allPrimitive) return JSON.stringify(value);
  }
  return JSON.stringify(canonicalise(value));
}

function canonicalise(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalise);
  if (typeof (value as { toJSON?: unknown }).toJSON === 'function') {
    return canonicalise((value as { toJSON(): unknown }).toJSON());
  }
  if (value instanceof Map) return { $map: sortByJson([...value]) };
  if (value instanceof Set) return { $set: sortByJson([...value]) };
  const out: Record<string, unknown> = {};
  const keys = Object.keys(value as object).sort();
  for (const k of keys) {
    out[k] = canonicalise((value as Record<string, unknown>)[k]);
  }
  return out;
}

/** Canonicalise the items of an unordered collection and put them in a fixed order. */
function sortByJson(items: unknown[]): unknown[] {
  return items
    .map((item) => {
      const canonical = canonicalise(item);
      return { canonical, json: JSON.stringify(canonical) ?? '' };
    })
    .sort((a, b) => (a.json < b.json ? -1 : a.json > b.json ? 1 : 0))
    .map((item) => item.canonical);
}

// ---------------------------------------------------------------------------
// Client-side hydration lookup
// ---------------------------------------------------------------------------

let hydrationGlobal = '__MIKATA_STATE__';

/**
 * Name of the window global the server's state script assigns. Call this
 * on the client with the same value passed to `renderToString({
 * stateGlobal })` when overriding the default `__MIKATA_STATE__`.
 */
export function setHydrationGlobal(name: string): void {
  hydrationGlobal = name;
}

const pendingEvictions = new Set<string>();

/**
 * Read pre-rendered data for a given query key from the hydration payload
 * embedded by `@mikata/server`. Returns `undefined` if no payload is present
 * (dev run, or the caller isn't on the client).
 *
 * The payload describes the page as it was when served, so each key is
 * only valid for the hydration pass: after its first read the key is
 * dropped on the next task. Queries created during that synchronous pass
 * (several instances sharing a key) all see it; a query created later —
 * after a client-side navigation — fetches fresh data instead of reusing
 * a snapshot from page load.
 */
export function readHydratedData<T>(serialiseKey: unknown): T | undefined {
  if (typeof globalThis === 'undefined') return undefined;
  const g = globalThis as unknown as Record<string, unknown>;
  const state = g[hydrationGlobal] as Record<string, unknown> | undefined;
  if (!state) return undefined;
  const key = stableStringify(serialiseKey);
  if (!Object.prototype.hasOwnProperty.call(state, key)) return undefined;
  if (!pendingEvictions.has(key)) {
    pendingEvictions.add(key);
    setTimeout(() => {
      pendingEvictions.delete(key);
      delete state[key];
    }, 0);
  }
  return (state[key] as T | undefined) ?? undefined;
}
