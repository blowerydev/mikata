/**
 * Build each benchmark app into a standalone production page: compiled with
 * the framework's own compiler, bundled and minified by esbuild, loaded as a
 * classic script so the page works from file://.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import * as babel from '@babel/core';

const browserDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(browserDir, '../../..');
const require = createRequire(import.meta.url);

export const FRAMEWORKS = ['mikata', 'solid', 'svelte', 'vue', 'react'] as const;
export type Framework = (typeof FRAMEWORKS)[number];

export interface BuiltApp {
  framework: Framework;
  htmlPath: string;
  /** Minified bundle size in bytes. */
  bytes: number;
  /** Gzipped bundle size in bytes. */
  gzipBytes: number;
}

const ENTRY: Record<Framework, string> = {
  mikata: 'apps/mikata/main.jsx',
  solid: 'apps/solid/main.jsx',
  svelte: 'apps/svelte/main.js',
  vue: 'apps/vue/main.js',
  react: 'apps/react/main.jsx',
};

/** Compile `.jsx` in one app directory with a Babel plugin or preset. */
function babelJsx(name: string, appDir: string, options: babel.TransformOptions): esbuild.Plugin {
  const filter = new RegExp(`[\\\\/]apps[\\\\/]${appDir}[\\\\/].*\\.jsx$`);
  return {
    name,
    setup(build) {
      build.onLoad({ filter }, async (args) => {
        const source = await readFile(args.path, 'utf8');
        const result = await babel.transformAsync(source, {
          filename: args.path,
          babelrc: false,
          configFile: false,
          ...options,
        });
        return { contents: result!.code!, loader: 'js' };
      });
    },
  };
}

/** Resolve Mikata to the production builds in this repo (`pnpm build` first). */
const mikataResolve: esbuild.Plugin = {
  name: 'mikata-resolve',
  setup(build) {
    build.onResolve({ filter: /^@mikata\/(reactivity|runtime)$/ }, (args) => {
      const pkg = args.path.slice('@mikata/'.length);
      return { path: resolve(repoRoot, 'packages', pkg, 'dist/prod/index.js') };
    });
  },
};

const svelteCompile: esbuild.Plugin = {
  name: 'svelte',
  setup(build) {
    build.onLoad({ filter: /\.svelte$/ }, async (args) => {
      const { compile } = await import('svelte/compiler');
      const source = await readFile(args.path, 'utf8');
      const { js } = compile(source, { filename: args.path, generate: 'client', dev: false });
      return { contents: js.code, loader: 'js', resolveDir: dirname(args.path) };
    });
  },
};

const vueTemplate: esbuild.Plugin = {
  name: 'vue-template',
  setup(build) {
    build.onLoad({ filter: /\.template\.html$/ }, async (args) => {
      const { compileTemplate } = await import('vue/compiler-sfc');
      const source = await readFile(args.path, 'utf8');
      const { code, errors } = compileTemplate({ source, filename: args.path, id: 'app', isProd: true });
      if (errors.length) throw new Error(`Vue template: ${errors.join('\n')}`);
      return { contents: code, loader: 'js', resolveDir: dirname(args.path) };
    });
  },
};

function pluginsFor(framework: Framework): esbuild.Plugin[] {
  switch (framework) {
    case 'mikata': {
      const { mikataJSXPlugin } = require(resolve(repoRoot, 'packages/compiler/dist/index.cjs'));
      return [mikataResolve, babelJsx('mikata-jsx', 'mikata', { parserOpts: { plugins: ['jsx'] }, plugins: [mikataJSXPlugin] })];
    }
    case 'solid':
      return [babelJsx('solid-jsx', 'solid', { presets: [[require.resolve('babel-preset-solid'), { generate: 'dom' }]] })];
    case 'svelte':
      return [svelteCompile];
    case 'vue':
      return [vueTemplate];
    case 'react':
      return [];
  }
}

export async function buildApps(outRoot: string, frameworks: readonly Framework[] = FRAMEWORKS): Promise<BuiltApp[]> {
  const css = await readFile(resolve(browserDir, 'shared/style.css'), 'utf8');
  const built: BuiltApp[] = [];
  for (const framework of frameworks) {
    const outDir = resolve(outRoot, framework);
    await mkdir(outDir, { recursive: true });
    const result = await esbuild.build({
      entryPoints: [resolve(browserDir, ENTRY[framework])],
      bundle: true,
      minify: true,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      jsx: 'automatic',
      conditions: ['production'],
      define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false' },
      plugins: pluginsFor(framework),
      write: false,
      logLevel: 'silent',
    });
    const js = result.outputFiles[0]!.contents;
    await writeFile(resolve(outDir, 'app.js'), js);
    const htmlPath = resolve(outDir, 'index.html');
    await writeFile(htmlPath, `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${framework}</title><style>${css}</style></head>
<body><div id="main"></div><script src="app.js"></script></body>
</html>
`);
    built.push({ framework, htmlPath, bytes: js.byteLength, gzipBytes: gzipSync(js).byteLength });
  }
  return built;
}
