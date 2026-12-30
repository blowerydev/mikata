import { formatIcu, looksLikeIcu } from './icu';

/**
 * Resolve a dot-path key on a nested object.
 * Returns the value at that path, or undefined if not found.
 */
export function resolveKey(
  obj: Record<string, unknown>,
  path: string
): string | Record<string, unknown> | undefined {
  let dot = path.indexOf('.');
  let current: unknown;
  if (dot < 0) {
    current = obj[path];
  } else {
    current = obj;
    let start = 0;
    while (dot >= 0) {
      if (current == null || typeof current !== 'object') return undefined;
      current = (current as Record<string, unknown>)[path.slice(start, dot)];
      start = dot + 1;
      dot = path.indexOf('.', start);
    }
    if (current == null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[path.slice(start)];
  }

  if (typeof current === 'string') return current;
  if (current != null && typeof current === 'object') return current as Record<string, unknown>;
  return undefined;
}

interface CompiledMustache {
  literals: string[];
  keys: string[];
}

const MUSTACHE_RE = /\{\{(\w+)\}\}/g;

function compileMustache(template: string): CompiledMustache | null {
  if (template.indexOf('{{') < 0) return null;
  MUSTACHE_RE.lastIndex = 0;
  let match = MUSTACHE_RE.exec(template);
  if (!match) return null;
  const literals: string[] = [];
  const keys: string[] = [];
  let lastIndex = 0;
  while (match) {
    literals.push(template.slice(lastIndex, match.index));
    keys.push(match[1]!);
    lastIndex = match.index + match[0].length;
    match = MUSTACHE_RE.exec(template);
  }
  literals.push(template.slice(lastIndex));
  return { literals, keys };
}

function runCompiledMustache(
  compiled: CompiledMustache,
  params: Record<string, unknown>,
): { text: string; insertedBrace: boolean } {
  const { literals, keys } = compiled;
  let out = literals[0]!;
  let insertedBrace = false;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    const val = params[key];
    if (val != null) {
      const str = String(val);
      if (!insertedBrace && str.indexOf('{') >= 0) insertedBrace = true;
      out += str;
    } else {
      out += `{{${key}}}`;
    }
    out += literals[i + 1]!;
  }
  return { text: out, insertedBrace };
}

/**
 * Replace {{param}} placeholders with values from the params object;
 * placeholders without a value are left as is. Exported for callers that
 * want interpolation without ICU parsing.
 */
export function interpolate(
  template: string,
  params: Record<string, unknown>
): string {
  if (template.indexOf('{{') < 0) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    params[key] != null ? String(params[key]) : `{{${key}}}`
  );
}

const EMPTY_PARAMS: Record<string, unknown> = Object.freeze({});

/**
 * Full formatter - runs `{{param}}` interpolation, then ICU if the result
 * contains a typed ICU tag (`,plural`/`,select`/`,number`/`,date`/`,time`).
 * Bare `{param}` is only substituted in messages that have such a tag. Pass
 * `icuFormatter` (e.g. one built on `intl-messageformat`) to replace the
 * default subset.
 */
export function formatMessage(
  template: string,
  params: Record<string, unknown> | undefined,
  locale: string,
  icuFormatter: (msg: string, params: Record<string, unknown>, locale: string) => string = formatIcu
): string {
  if (template.indexOf('{') < 0) return template;
  const p = params ?? EMPTY_PARAMS;
  let out = template.indexOf('{{') >= 0 ? interpolate(template, p) : template;
  if (looksLikeIcu(out)) out = icuFormatter(out, p, locale);
  return out;
}

type CachedTranslation =
  | { kind: 'missing' }
  | { kind: 'object' }
  | { kind: 'static'; raw: string }
  | { kind: 'mustache'; raw: string; compiled: CompiledMustache }
  | { kind: 'icu'; raw: string; compiled: CompiledMustache | null };

const dictionaryCache = new WeakMap<Record<string, unknown>, Map<string, CachedTranslation>>();

function getCachedTranslation(
  messages: Record<string, unknown>,
  key: string,
): CachedTranslation {
  let map = dictionaryCache.get(messages);
  if (!map) {
    map = new Map();
    dictionaryCache.set(messages, map);
  }
  let entry = map.get(key);
  if (entry) return entry;

  const value = resolveKey(messages, key);
  if (value === undefined) {
    entry = { kind: 'missing' };
  } else if (typeof value !== 'string') {
    entry = { kind: 'object' };
  } else if (value.indexOf('{') < 0) {
    entry = { kind: 'static', raw: value };
  } else {
    const compiled = compileMustache(value);
    if (looksLikeIcu(value)) {
      entry = { kind: 'icu', raw: value, compiled };
    } else if (compiled) {
      entry = { kind: 'mustache', raw: value, compiled };
    } else {
      entry = { kind: 'static', raw: value };
    }
  }
  map.set(key, entry);
  return entry;
}

/**
 * Create the t() function that resolves keys against the current messages.
 *
 * - `getCurrentMessages` returns the messages for the active locale (reactive - reads locale signal)
 * - `getFallbackMessages` returns fallback locale messages
 * - `getLocale` returns the current locale string (reactive)
 */
export function createTranslateFunction<T extends Record<string, unknown>>(
  getCurrentMessages: () => T,
  getFallbackMessages: () => T | undefined,
  getLocale: () => string,
  onMissingKey?: (key: string, locale: string) => string | void,
  icuFormatter?: (msg: string, params: Record<string, unknown>, locale: string) => string
) {
  const formatIcuFn = icuFormatter ?? formatIcu;

  function t(key: string, params?: Record<string, unknown>): string {
    // Read current messages (creates reactive dependency on locale)
    const messages = getCurrentMessages();
    let entry = getCachedTranslation(messages, key);

    // Fallback
    if (entry.kind === 'missing') {
      const fallback = getFallbackMessages();
      if (fallback && fallback !== messages) {
        entry = getCachedTranslation(fallback, key);
      }
    }

    if (entry.kind === 'static') {
      return entry.raw;
    }

    if (entry.kind === 'mustache') {
      if (!params) return entry.raw;
      const { text, insertedBrace } = runCompiledMustache(entry.compiled, params);
      if (insertedBrace && looksLikeIcu(text)) {
        return formatIcuFn(text, params, getLocale());
      }
      return text;
    }

    if (entry.kind === 'icu') {
      const p = params ?? EMPTY_PARAMS;
      const out = entry.compiled ? runCompiledMustache(entry.compiled, p).text : entry.raw;
      return formatIcuFn(out, p, getLocale());
    }

    // Missing key
    if (entry.kind === 'missing') {
      if (onMissingKey) {
        const result = onMissingKey(key, getLocale());
        if (typeof result === 'string') return result;
      }
      if (__DEV__) {
        console.warn(`[mikata/i18n] Missing translation key: "${key}" for locale "${getLocale()}"`);
      }
      return key;
    }

    // Value is an object (likely a plural or nested namespace) - not a string
    if (__DEV__) {
      console.warn(
        `[mikata/i18n] Key "${key}" resolved to an object. Use t.plural() for plural keys, ` +
        `or access a deeper path.`
      );
    }
    return key;
  }

  return t;
}
