import type { ReadSignal } from '@mikata/reactivity';
import type { Formatters } from './types';

const MAX_FORMATTER_CACHE = 512;

// Dedicated no-options caches keyed directly by locale.
const noOptsNumberCache = new Map<string, Intl.NumberFormat>();
const noOptsDateCache = new Map<string, Intl.DateTimeFormat>();
const noOptsRelCache = new Map<string, Intl.RelativeTimeFormat>();
const noOptsListCache = new Map<string, Intl.ListFormat>();

// Bounded structural cache for inline options literals ("type:locale:serializedOpts").
const formatterCache = new Map<string, unknown>();

function getCachedNoOpts<T>(
  map: Map<string, T>,
  loc: string,
  factory: () => T,
): T {
  let instance = map.get(loc);
  if (!instance) {
    instance = factory();
    map.set(loc, instance);
  }
  return instance;
}

function getCachedWithOpts<T>(
  kind: string,
  loc: string,
  options: object,
  factory: () => T,
): T {
  const key = `${kind}:${loc}:${fastOptionsKey(options)}`;
  let instance = formatterCache.get(key) as T | undefined;
  if (!instance) {
    if (formatterCache.size >= MAX_FORMATTER_CACHE) {
      formatterCache.clear();
    }
    instance = factory();
    formatterCache.set(key, instance);
  }
  return instance;
}

/**
 * Fast shallow key serializer for Intl options objects (typically 1-4 primitive
 * fields like `{ style: 'currency', currency: 'USD' }`), avoiding JSON.stringify
 * on the hot path. Falls back to JSON.stringify only if a nested object appears.
 */
function fastOptionsKey(options: object): string {
  const rec = options as Record<string, unknown>;
  let out = '';
  for (const k in rec) {
    const v = rec[k];
    if (v === undefined) continue;
    const t = typeof v;
    if (t === 'object' && v !== null) {
      return JSON.stringify(options);
    }
    out += out ? `|${k}=${String(v)}` : `${k}=${String(v)}`;
  }
  return out;
}

/**
 * Create locale-reactive Intl formatter wrappers.
 * Each method reads the locale signal, creating a reactive dependency.
 * Formatter instances are cached per locale + options combination.
 */
export function createFormatters(locale: ReadSignal<string>): Formatters {
  return {
    number(value: number, options?: Intl.NumberFormatOptions): string {
      const loc = locale();
      const fmt = options
        ? getCachedWithOpts('n', loc, options, () => new Intl.NumberFormat(loc, options))
        : getCachedNoOpts(noOptsNumberCache, loc, () => new Intl.NumberFormat(loc));
      return fmt.format(value);
    },

    date(value: Date | number, options?: Intl.DateTimeFormatOptions): string {
      const loc = locale();
      const fmt = options
        ? getCachedWithOpts('d', loc, options, () => new Intl.DateTimeFormat(loc, options))
        : getCachedNoOpts(noOptsDateCache, loc, () => new Intl.DateTimeFormat(loc));
      return fmt.format(value);
    },

    relativeTime(
      value: number,
      unit: Intl.RelativeTimeFormatUnit,
      options?: Intl.RelativeTimeFormatOptions
    ): string {
      const loc = locale();
      const fmt = options
        ? getCachedWithOpts('r', loc, options, () => new Intl.RelativeTimeFormat(loc, options))
        : getCachedNoOpts(noOptsRelCache, loc, () => new Intl.RelativeTimeFormat(loc));
      return fmt.format(value, unit);
    },

    list(values: string[], options?: Intl.ListFormatOptions): string {
      const loc = locale();
      const fmt = options
        ? getCachedWithOpts('l', loc, options, () => new Intl.ListFormat(loc, options))
        : getCachedNoOpts(noOptsListCache, loc, () => new Intl.ListFormat(loc));
      return fmt.format(values);
    },
  };
}
