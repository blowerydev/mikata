// @vitest-environment node
/**
 * Checks on the published shape of the packages. Runs against `dist`, so
 * `pnpm build` must have run first (other tests resolve to package sources).
 *
 *   - Sibling @mikata/* packages are peer dependencies, so an app never
 *     ends up with two copies of the reactive runtime.
 *   - `__DEV__` is a `process.env.NODE_ENV` check that bundlers fold, so a
 *     production bundle drops every dev-only branch.
 */
import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const packagesDir = path.join(root, 'packages');

// These tests start processes and load tools like esbuild, which is slow in CI.
vi.setConfig({ testTimeout: 30_000 });

// Run outside Vitest's source aliases. The package's own name resolves
// through its exports map from the Kit directory, just as in an installed app.
describe('Kit subpath contexts', () => {
  it.each(['import', 'require'])('shares server providers across %s entries', (format) => {
    const program = `
      import { createRequire } from 'node:module';
      const require = createRequire(import.meta.url);
      const { renderRoute } = await ${format}('@mikata/kit/server');
      const { useLoaderData } = await ${format}('@mikata/kit/loader');
      const { useActionData } = await ${format}('@mikata/kit/action');
      const { useMeta } = await ${format}('@mikata/kit/head');
      const { Form } = await ${format}('@mikata/kit/form');
      let data, action;
      const routes = [{ path: '/', lazy: async () => ({
        load: () => 42,
        action: () => 'saved',
        default: () => {
          data = useLoaderData()();
          action = useActionData()();
          useMeta({ title: 'Profile' });
          return Form({});
        },
      }) }];
      const options = { url: '/', csrf: { secret: 'integration-test-only' } };
      const get = await renderRoute(routes, options);
      const token = get.html.match(/name="_csrf" value="([^"]+)"/)?.[1];
      if (!token) throw new Error('Missing CSRF field');
      const post = await renderRoute(routes, {
        ...options,
        cookieHeader: get.setCookies[0].split(';')[0],
        request: new Request('http://localhost/', {
          method: 'POST', body: new URLSearchParams({ _csrf: token }),
        }),
      });
      console.log(JSON.stringify({ data, action, status: post.status, head: post.headTags }));
    `;
    for (const flags of [[], ['--conditions=production']]) {
      const output = execFileSync(process.execPath, [...flags, '--input-type=module', '-e', program], {
        cwd: path.join(packagesDir, 'kit'), encoding: 'utf8',
      });
      expect(JSON.parse(output)).toEqual({
        data: 42, action: 'saved', status: 200, head: expect.stringContaining('Profile'),
      });
    }
  });
});

describe('ESLint plugin CommonJS build', () => {
  const pluginDir = path.join(packagesDir, 'eslint-plugin');
  const requireFromPlugin = createRequire(path.join(pluginDir, 'package.json'));

  it('exposes the plugin fields on the required module', () => {
    const plugin = requireFromPlugin('@mikata/eslint-plugin');
    expect(plugin.configs).toBe(plugin.default.configs);
    expect(plugin.rules).toBe(plugin.default.rules);
  });

  it.each(['legacy-recommended', 'legacy-recommended-kit'])(
    'loads plugin:@mikata/%s from an eslintrc config',
    async (preset) => {
      const { LegacyESLint } = requireFromPlugin('eslint/use-at-your-own-risk');
      const eslint = new LegacyESLint({
        cwd: pluginDir,
        useEslintrc: false,
        resolvePluginsRelativeTo: pluginDir,
        overrideConfig: {
          root: true,
          extends: [`plugin:@mikata/${preset}`],
          parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
        },
      });
      const [result] = await eslint.lintText('export async function App() {}', {
        filePath: 'app.js',
      });
      expect(result.messages.map((m: { ruleId: string }) => m.ruleId)).toContain(
        '@mikata/no-async-component',
      );
    },
  );
});

type Manifest = {
  name: string;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

function manifests(): Manifest[] {
  return readdirSync(packagesDir)
    .map((dir) => path.join(packagesDir, dir, 'package.json'))
    .filter((file) => existsSync(file))
    .map((file) => JSON.parse(readFileSync(file, 'utf8')) as Manifest);
}

describe('package manifests', () => {
  it('declares sibling @mikata packages as peers, never as dependencies', () => {
    for (const pkg of manifests()) {
      // The umbrella package is the one place that owns the core install.
      if (pkg.name === 'mikata') continue;
      const internal = Object.keys(pkg.dependencies ?? {}).filter((d) => d.startsWith('@mikata/'));
      expect({ pkg: pkg.name, internal }).toEqual({ pkg: pkg.name, internal: [] });
      for (const peer of Object.keys(pkg.peerDependencies ?? {})) {
        if (!peer.startsWith('@mikata/')) continue;
        // Workspace builds still need the sibling linked locally.
        expect(pkg.devDependencies?.[peer], `${pkg.name} devDependencies.${peer}`).toBeDefined();
        // Publishes as a caret range, like every other sibling peer.
        expect(pkg.peerDependencies![peer], `${pkg.name} peerDependencies.${peer}`).toBe(
          'workspace:^',
        );
      }
    }
  });

  // Every file an `exports` map points at must exist after `pnpm build`,
  // so a tsup entry and its export entry can't drift apart.
  it('points every export condition at a built file', () => {
    for (const dir of readdirSync(packagesDir)) {
      const file = path.join(packagesDir, dir, 'package.json');
      if (!existsSync(file)) continue;
      const pkg = JSON.parse(readFileSync(file, 'utf8')) as { exports?: unknown };
      const missing = exportTargets(pkg.exports).filter(
        (target) => !existsSync(path.join(packagesDir, dir, target)),
      );
      expect({ pkg: dir, missing }).toEqual({ pkg: dir, missing: [] });
    }
  });

  // Packages that read `__DEV__` ship `dist/prod` and `dist/node` builds;
  // each export entry must route the `production` and `node` conditions
  // to them or consumers silently get the slower default build.
  it('exposes production and node builds for packages that read __DEV__', () => {
    for (const dir of readdirSync(packagesDir)) {
      if (!existsSync(path.join(packagesDir, dir, 'src/dev-flag.d.ts'))) continue;
      const pkg = JSON.parse(
        readFileSync(path.join(packagesDir, dir, 'package.json'), 'utf8'),
      ) as { exports: Record<string, unknown> };
      for (const [subpath, entry] of Object.entries(pkg.exports)) {
        if (typeof entry !== 'object' || entry === null) continue;
        expect(Object.keys(entry), `${dir} exports["${subpath}"]`).toEqual(
          expect.arrayContaining(['production', 'node']),
        );
      }
    }
  });
});

function exportTargets(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value).flatMap(exportTargets);
}

// The other tests run with `__DEV__` on, where hot updates track nodes too.
describe('production build of the runtime', () => {
  it('follows a root that nested control flow has swapped', () => {
    const program = `
      import { createRequire } from 'node:module';
      const { JSDOM } = createRequire(${JSON.stringify(path.join(root, 'package.json'))})('jsdom');
      globalThis.document = new JSDOM('<main></main>').window.document;
      const { each, ErrorBoundary, render, show } = await import('@mikata/runtime');
      const { effect, flushSync, signal } = await import('@mikata/reactivity');
      const text = (value) => document.createTextNode(value);
      const [broken, setBroken] = signal(false);
      const [items, setItems] = signal([1, 2, 3]);
      const row = (item) => ErrorBoundary({
        fallback: () => text('e' + item),
        get children() {
          effect(() => { if (broken()) throw new Error('boom'); });
          return text('r' + item);
        },
      });
      const main = document.querySelector('main');
      render(() => show(() => items().length, () => row(0), () => text('off')), main);
      const list = document.createElement('ul');
      render(() => each(items, row), list);
      const seen = [];
      const see = () => { flushSync(); seen.push(main.textContent + ' ' + list.textContent); };
      see();
      setBroken(true); see();
      setItems([3, 1, 4]); see();
      setItems([]); see();
      console.log(JSON.stringify(seen));
    `;
    const output = execFileSync(
      process.execPath, ['--conditions=production', '--input-type=module', '-e', program],
      { cwd: path.join(packagesDir, 'runtime'), encoding: 'utf8' },
    );
    expect(JSON.parse(output)).toEqual(['r0 r1r2r3', 'e0 e1e2e3', 'e0 e3e1e4', 'off ']);
  });
});

const requireFromTsup = createRequire(createRequire(import.meta.url).resolve('tsup'));
const esbuild = requireFromTsup('esbuild') as typeof import('esbuild');

it('sets read-only SVG properties in a classic script, which is not in strict mode', async () => {
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `
        import { _setClass, _setProp, _template } from '@mikata/runtime';
        const circle = _template('<circle></circle>', true).cloneNode(true);
        _setProp(circle, 'cx', 5);
        _setClass(circle, 'a');
        result.html = circle.outerHTML;
      `,
      resolveDir: path.join(packagesDir, 'runtime'),
    },
    bundle: true, write: false, format: 'iife', platform: 'browser', conditions: ['production'],
  });
  const { JSDOM } = createRequire(path.join(root, 'package.json'))('jsdom');
  const result = { html: '' };
  new Function('document', 'result', outputFiles[0]!.text)(new JSDOM('').window.document, result);
  expect(result.html).toBe('<circle cx="5" class="a"></circle>');
});

describe('__DEV__ in package builds', () => {
  async function bundle(entry: string, nodeEnv: string): Promise<string> {
    const result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      minify: true,
      define: { 'process.env.NODE_ENV': JSON.stringify(nodeEnv) },
      external: ['@mikata/*'],
      logLevel: 'silent',
    });
    return result.outputFiles[0]!.text;
  }

  const reactivityDist = path.join(packagesDir, 'reactivity/dist/index.js');
  const devOnlyMessage = 'Circular dependency detected in computed';

  it('drops dev-only code from production bundles', async () => {
    const prod = await bundle(reactivityDist, 'production');
    expect(prod).not.toContain(devOnlyMessage);
    expect(prod).not.toContain('process.env');
  });

  it('keeps dev-only code in development bundles', async () => {
    const dev = await bundle(reactivityDist, 'development');
    expect(dev).toContain(devOnlyMessage);
  });

  it('ships a production build with dev-only code already removed', () => {
    const prod = readFileSync(path.join(packagesDir, 'reactivity/dist/prod/index.js'), 'utf8');
    expect(prod).not.toContain(devOnlyMessage);
    expect(prod).not.toContain('process.env');
  });

  it('reads process.env once in the node build', () => {
    // Unbundled Node pays for every `process.env` read; the node build
    // hoists the check so hot paths only read a constant.
    for (const pkg of ['reactivity', 'runtime']) {
      const node = readFileSync(path.join(packagesDir, pkg, 'dist/node/index.js'), 'utf8');
      expect(node.match(/process\.env/g), pkg).toHaveLength(1);
    }
  });

  it('resolves the node and production builds through export conditions', () => {
    const exports = (JSON.parse(
      readFileSync(path.join(packagesDir, 'reactivity/package.json'), 'utf8'),
    ) as { exports: Record<string, Record<string, unknown>> }).exports['.']!;
    const keys = Object.keys(exports);
    // Condition order matters: the first match wins.
    expect(keys.indexOf('production')).toBeLessThan(keys.indexOf('node'));
    expect(keys.indexOf('node')).toBeLessThan(keys.indexOf('import'));
    expect(exports.production).toEqual({
      import: './dist/prod/index.js',
      require: './dist/prod/index.cjs',
    });
    expect(exports.node).toEqual({
      import: './dist/node/index.js',
      require: './dist/node/index.cjs',
    });
  });
});
