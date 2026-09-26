/**
 * Shared tsup configs for the packages: `libraryConfig()` for a plain
 * ESM + CJS library with type declarations, and `devFlagConfig()` for
 * packages that read `__DEV__`.
 *
 * Dev-flag handling:
 *
 * Every package that reads `__DEV__` is built three times, selected by
 * export conditions:
 *
 * - `dist/prod/` (`production`): `__DEV__` is replaced with `false`, so
 *   dev-only code is gone regardless of the consumer's minifier. Vite and
 *   webpack resolve this condition in production builds; Node picks it
 *   with `--conditions=production`.
 * - `dist/node/` (`node`): every `__DEV__` read is one shared binding,
 *   `const __DEV__ = process.env.NODE_ENV !== 'production'`. Node reads
 *   `process.env` once at load. Inlining the expression at every site
 *   made hot paths (effect runs, list reconciliation) several times
 *   slower when the dist runs unbundled, e.g. SSR from `node_modules`.
 * - `dist/` (default): every `__DEV__` read becomes the inline expression
 *   `(process.env.NODE_ENV !== 'production')`. Bundlers substitute
 *   `process.env.NODE_ENV`, each check folds to a literal, and the
 *   minifier drops the dev-only branch. A shared binding folds too, but
 *   esbuild's minifier doesn't propagate a bundled `var` into its uses,
 *   so bundles that don't resolve `production` keep this form.
 *
 * Loading the ESM build straight into a browser without a bundler is not
 * supported (the JSX compiler already requires one).
 */
import { rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'esbuild';
import type { Options } from 'tsup';

type FlagMode = 'inline' | 'shared' | 'production';

const DEV_EXPRESSION = "(process.env.NODE_ENV !== 'production')";
const FLAG_MODULE = 'mikata:dev-flag';
// Packages declare the flag once in `src/dev-flag.d.ts` (esbuild never loads
// it); skip any inline `declare const __DEV__: boolean;` all the same.
const DEV_READ = /(?<!declare const )\b__DEV__\b/g;
const DEV_DECLARE = /^\s*declare const __DEV__: boolean;\s*$/gm;

export function devFlagPlugin(mode: FlagMode): Plugin {
  return {
    name: 'mikata-dev-flag',
    setup(build) {
      build.onResolve({ filter: /^mikata:dev-flag$/ }, () => ({
        path: 'dev-flag',
        namespace: 'mikata-dev-flag',
      }));
      build.onLoad({ filter: /.*/, namespace: 'mikata-dev-flag' }, () => ({
        contents: `export const __DEV__ = ${DEV_EXPRESSION};`,
        loader: 'js',
      }));
      build.onLoad({ filter: /[\\/]src[\\/].*\.tsx?$/ }, async (args) => {
        const source = await readFile(args.path, 'utf8');
        if (!source.includes('__DEV__')) return undefined;
        let contents: string;
        if (mode === 'production') contents = source.replace(DEV_READ, 'false');
        else if (mode === 'inline') contents = source.replace(DEV_READ, DEV_EXPRESSION);
        else {
          contents = `import { __DEV__ } from '${FLAG_MODULE}';\n` +
            source.replace(DEV_DECLARE, '');
        }
        return { contents, loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' };
      });
    },
  };
}

/**
 * tsup config for a package that doesn't read `__DEV__`: one ESM + CJS
 * build of `src/index.ts` with type declarations. `options` overrides.
 */
export function libraryConfig(options: Options = {}): Options {
  return {
    entry: ['src/index.ts'],
    format: ['esm', 'cjs'],
    dts: true,
    clean: true,
    treeshake: true,
    ...options,
  };
}

/**
 * tsup config for a package that reads `__DEV__`: the default build (with
 * type declarations) plus the `dist/node` and `dist/prod` builds. `dist`
 * is cleared here rather than via tsup's `clean`, because the builds run
 * in parallel and one's clean would race the others' output.
 */
export function devFlagConfig(options: Options): Options[] {
  rmSync('dist', { recursive: true, force: true });
  const shared: Options = {
    format: ['esm', 'cjs'],
    treeshake: true,
    ...options,
    clean: false,
  };
  return [
    { dts: true, ...shared, esbuildPlugins: [devFlagPlugin('inline')] },
    { ...shared, dts: false, outDir: 'dist/node', esbuildPlugins: [devFlagPlugin('shared')] },
    { ...shared, dts: false, outDir: 'dist/prod', esbuildPlugins: [devFlagPlugin('production')] },
  ];
}
