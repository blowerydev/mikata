import type { ReadSignal } from '@mikata/reactivity';

// --- Recursive dot-path key extraction ---

type Prev = [never, 0, 1, 2, 3];

// --- Plural categories ---

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';
export type PluralMessages = Partial<Record<PluralCategory, string>>;

type IsPluralDict<T> = T extends Record<string, unknown>
  ? keyof T extends never
    ? false
    : Exclude<keyof T, PluralCategory> extends never
      ? true
      : false
  : false;

/**
 * Extract all leaf dot-path keys from a nested translation dictionary.
 * Intermediate namespace objects are excluded (except plural dicts such as
 * `{ one: '...', other: '...' }`, which are leaf keys for `t.plural()`).
 * Limits recursion depth to 4 levels.
 *
 * Example:
 *   { nav: { home: 'Home', about: 'About' }, greeting: 'Hi' }
 *   → 'nav.home' | 'nav.about' | 'greeting'
 */
export type TranslationKeys<T, D extends number = 4> = [D] extends [never]
  ? never
  : T extends object
    ? {
        [K in keyof T]-?: K extends string | number
          ? T[K] extends Record<string, unknown>
            ? IsPluralDict<T[K]> extends true
              ? `${K}`
              : `${K}.${TranslationKeys<T[K], Prev[D]>}`
            : `${K}`
          : never;
      }[keyof T]
    : '';

// --- Options ---

export interface I18nOptions<T extends Record<string, unknown>> {
  /** Initial locale */
  locale: string;
  /** Locale to fall back to when a key is missing */
  fallbackLocale: string;
  /** Pre-loaded translation dictionaries keyed by locale */
  messages: Record<string, T>;
  /** Async loader for fetching locale data at runtime (CDN, API, etc.) */
  loader?: (locale: string) => Promise<T>;
  /** Called when a key is missing. Return a string to use as fallback. */
  onMissingKey?: (key: string, locale: string) => string | void;
  /**
   * Override the ICU formatter. It is only called for messages containing a
   * `{n, plural, ...}`, `{n, selectordinal, ...}`, `{g, select, ...}`,
   * `{n, number}`, `{d, date}` or `{t, time}` tag; other messages only get `{{param}}` interpolation. The
   * default also handles `#` and bare `{arg}` within those messages. Plug in
   * a fuller formatter (e.g. one built on `intl-messageformat`) when you need
   * `offset:` or `'`-quote escaping.
   */
  formatter?: (message: string, params: Record<string, unknown>, locale: string) => string;
}

// --- Translate function ---

export interface TranslateFunction<T extends Record<string, unknown>> {
  (key: TranslationKeys<T>, params?: Record<string, unknown>): string;
  plural: (key: TranslationKeys<T>, count: number, params?: Record<string, unknown>) => string;
}

// --- Formatters ---

export interface Formatters {
  number(value: number, options?: Intl.NumberFormatOptions): string;
  date(value: Date | number, options?: Intl.DateTimeFormatOptions): string;
  relativeTime(value: number, unit: Intl.RelativeTimeFormatUnit, options?: Intl.RelativeTimeFormatOptions): string;
  list(values: string[], options?: Intl.ListFormatOptions): string;
}

// --- I18n instance ---

export interface I18nInstance<T extends Record<string, unknown>> {
  /** Reactive getter for the current locale */
  locale: ReadSignal<string>;
  /** Switch locale - loads translations via loader if needed */
  setLocale: (locale: string) => Promise<void>;
  /** Reactive getter for loading state (true while fetching translations) */
  loading: ReadSignal<boolean>;
  /** Translation function */
  t: TranslateFunction<T>;
  /** Intl-based formatters */
  fmt: Formatters;
}
