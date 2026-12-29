import { describe, expect, it } from 'vitest';
import * as mikata from '../src/index';
import * as reactivity from '@mikata/reactivity';
import * as runtime from '@mikata/runtime';
import * as store from '@mikata/store';
import * as i18n from '@mikata/i18n';
import * as form from '@mikata/form';
import * as icons from '@mikata/icons';
import * as router from '@mikata/router';

// Value exports deliberately left out of the umbrella. Everything else a
// sub-package exports must be re-exported from `mikata`. Types can't be
// checked at runtime; keep `src/index.ts` type re-exports in step by hand.
const EXCLUDED: Record<string, readonly string[]> = {
  reactivity: [
    // Scope plumbing for integrations.
    'setCurrentScope',
    // Devtools introspection.
    'suppressLeakTracking',
    'getGraphSnapshot',
    'getStats',
    'findNodeById',
    'traceDependencies',
    'traceSubscribers',
    'getNodesByKind',
    'findNodesByLabel',
    'recordEffectRun',
  ],
  runtime: [
    // Hydration plumbing and component-authoring internals.
    'adoptElement',
    'isHydrating',
    'SUSPENSE_CONTEXT_KEY',
  ],
  store: [
    // SSR data-collection registry, used by @mikata/server and kit.
    'beginCollect',
    'endCollect',
    'collectAll',
    'createSSRRegistry',
    'hasPendingSSRQueries',
    'readHydratedData',
    'setHydrationGlobal',
    'stableStringify',
  ],
  i18n: [
    // Low-level message formatting behind `t()`.
    'formatIcu',
    'parseIcu',
    'looksLikeIcu',
    'formatMessage',
    'interpolate',
  ],
  form: [],
  icons: [],
  router: [
    // Testing helper; lives with the router so tests can import it.
    'createTestRouter',
    // Path-pattern primitives shared with @mikata/kit.
    'compilePattern',
    'execPattern',
    'fillParams',
  ],
};

// Whole families excluded by shape rather than by name.
const EXCLUDED_MATCHING: Record<string, (key: string) => boolean> = {
  // Built-in icon nodes (`Close`, `Search`, `Edit`, ...). Import them from
  // @mikata/icons so generic names stay out of the umbrella namespace.
  icons: (key) => /^[A-Z]/.test(key),
};

const PACKAGES: Record<string, Record<string, unknown>> = {
  reactivity,
  runtime,
  store,
  i18n,
  form,
  icons,
  router,
};

describe('mikata umbrella exports', () => {
  for (const [name, mod] of Object.entries(PACKAGES)) {
    it(`re-exports the public API of @mikata/${name}`, () => {
      const excluded = new Set(EXCLUDED[name]);
      const matching = EXCLUDED_MATCHING[name] ?? (() => false);
      const missing = Object.keys(mod).filter(
        (key) =>
          !key.startsWith('_') && !excluded.has(key) && !matching(key) && !(key in mikata),
      );
      expect(missing).toEqual([]);
    });

    it(`has no stale exclusions for @mikata/${name}`, () => {
      const stale = EXCLUDED[name]!.filter((key) => !(key in mod));
      expect(stale).toEqual([]);
    });
  }

  it('re-exports the same bindings as the sub-packages', () => {
    for (const mod of Object.values(PACKAGES)) {
      for (const [key, value] of Object.entries(mod)) {
        if (key in mikata) {
          expect((mikata as Record<string, unknown>)[key]).toBe(value);
        }
      }
    }
  });

  it('does not leak underscore-prefixed compiler internals', () => {
    const internalKeys = Object.keys(mikata).filter((key) => key.startsWith('_'));
    expect(internalKeys).toEqual([]);
  });
});
