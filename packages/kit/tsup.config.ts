import { devFlagConfig } from '../../scripts/tsup-dev';

export default devFlagConfig({
  // Subpath providers and consumers must share the same context symbols
  // in both CJS and ESM, including when imported through different entries.
  splitting: true,
  entry: [
    'src/index.ts',
    'src/plugin.ts',
    'src/client.ts',
    'src/server.ts',
    'src/loader.ts',
    'src/action.ts',
    'src/form.ts',
    'src/head.ts',
    'src/api.ts',
    'src/cookies.ts',
    'src/session.ts',
    'src/session-browser.ts',
    'src/csrf.ts',
    'src/csrf-server.ts',
    'src/adapter-node.ts',
    'src/adapter-edge.ts',
    'src/prerender.ts',
  ],
  external: ['vite'],
});
