import { defineConfig } from 'vitest/config';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Resolve `@mikata/*` imports to package sources, not `dist/`. Without this,
// cross-package imports load whatever was last built (possibly from another
// branch), so a green run would not reflect the code under test. Published
// build shape is covered separately by integration/src/build-artifacts.test.ts.
const packagesDir = resolve(__dirname, 'packages');
const sourceAliases = readdirSync(packagesDir)
  .filter((name) => existsSync(resolve(packagesDir, name, 'src/index.ts')))
  .flatMap((name) => [
    {
      // Single-segment subpath exports (`@mikata/kit/server`) map to
      // `src/<subpath>.ts`; deeper ones resolve to `dist/`.
      find: new RegExp(`^@mikata/${name}/([a-z-]+)$`),
      replacement: resolve(packagesDir, name, 'src/$1.ts'),
    },
    {
      find: new RegExp(`^@mikata/${name}$`),
      replacement: resolve(packagesDir, name, 'src/index.ts'),
    },
  ]);

export default defineConfig({
  resolve: {
    alias: sourceAliases,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // apps/docs has its own vitest.config.ts with the @mikata/compiler
    // plugin wired in; those tests import `.tsx` components that rely
    // on the plugin's JSX transform. Root runs them via a dedicated
    // `test:docs` script instead of discovering them here, so the root
    // config stays plugin-free for everything else.
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'apps/docs/**',
      // Other checkouts of this repository.
      '.claude/**',
    ],
  },
  define: {
    __DEV__: 'true',
  },
});
