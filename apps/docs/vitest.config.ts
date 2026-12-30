import { defineConfig } from 'vitest/config';
import mikata from '@mikata/compiler';

// Local config so JSX test files get the Mikata transform - importing
// Playground.tsx into a `.tsx` test requires the same Babel pass that
// prod builds use. Root vitest.config.ts has no plugins, so per-app
// configs stay opt-in instead of leaking JSX semantics monorepo-wide.
export default defineConfig({
  plugins: [
    mikata(),
    {
      name: 'docs-test-virtuals',
      resolveId(id) {
        if (id === 'virtual:mikata-nav' || id === 'virtual:ui-components') {
          return '\0' + id;
        }
      },
      load(id) {
        if (id === '\0virtual:mikata-nav') return 'export const nav = []; export default nav;';
        if (id === '\0virtual:ui-components') return 'export const componentGroups = [];';
      },
    },
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
  define: {
    __DEV__: 'true',
  },
});
