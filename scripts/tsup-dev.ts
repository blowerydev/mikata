/**
 * esbuild plugin that rewrites every `__DEV__` read in package sources to
 * the inline expression `(process.env.NODE_ENV !== 'production')`.
 *
 * Inlining at each site (rather than injecting one shared variable) is
 * what makes the flag strippable: Vite, webpack, Rollup (with replace) and
 * esbuild substitute `process.env.NODE_ENV` at build time, so each check
 * becomes `"production" !== "production"`, folds to `false`, and the
 * minifier drops the dev-only branch. A shared `var __DEV__ = …` folds to
 * `false` too, but minifiers don't propagate a `var` into its uses, so the
 * dev code survived. Node evaluates the expression at runtime.
 *
 * Loading the ESM build straight into a browser without a bundler is not
 * supported (the JSX compiler already requires one).
 */
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'esbuild';

const DEV_EXPRESSION = "(process.env.NODE_ENV !== 'production')";
// Skip the `declare const __DEV__: boolean;` ambient declarations.
const DEV_READ = /(?<!declare const )\b__DEV__\b/g;

export const devFlagPlugin: Plugin = {
  name: 'mikata-dev-flag',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/].*\.tsx?$/ }, async (args) => {
      const source = await readFile(args.path, 'utf8');
      if (!source.includes('__DEV__')) return undefined;
      return {
        contents: source.replace(DEV_READ, DEV_EXPRESSION),
        loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts',
      };
    });
  },
};
