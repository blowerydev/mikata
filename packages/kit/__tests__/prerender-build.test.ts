// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import mikataKit from '../src/plugin';

const packages = fileURLToPath(new URL('../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(process.cwd(), '.mikata-prerender-'));
  mkdirSync(join(root, 'src/routes'), { recursive: true });
  mkdirSync(join(root, 'dist/client'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{ "type": "module" }');
  writeFileSync(join(root, 'dist/client/index.html'), '<html><head></head><body><!--ssr-outlet--></body></html>');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function ssrBuild(render: string) {
  writeFileSync(
    join(root, 'src/entry-server.js'),
    `export const routes = [{ path: '/' }, { path: '/about' }];
     export function render({ url }) { ${render} }`,
  );
  return build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [mikataKit({ prerender: { notFoundHtml: false } })],
    build: { ssr: 'src/entry-server.js', outDir: 'dist/server' },
  });
}

it('writes the pages of a healthy site', async () => {
  await ssrBuild('return { html: `<p>at ${url}</p>` };');
  expect(readFileSync(join(root, 'dist/static/about/index.html'), 'utf8')).toContain('<p>at /about</p>');
}, 20000);

it('fails the build when a page fails, naming the page', async () => {
  await expect(
    ssrBuild(`if (url === '/about') throw new Error('about is broken'); return { html: '' };`),
  ).rejects.toThrow('Prerender failed');
  const logged = vi.mocked(console.error).mock.calls.map((args) => args.join(' '));
  expect(logged).toContain('  /about: about is broken');
  expect(existsSync(join(root, 'dist/static/about/index.html'))).toBe(false);
}, 20000);

it('checks hydration although the server bundle has its own copy of the kit', async () => {
  // Navigates by position to a node the server left out of its HTML.
  writeFileSync(join(root, 'src/Broken.js'), `
    import { _template, isHydrating } from '@mikata/runtime';
    export default () => {
      const root = _template('<main><p>a</p></main>').cloneNode(true);
      if (isHydrating()) root.firstChild.nextSibling.id = 'missing';
      return root;
    };`);
  writeFileSync(join(root, 'src/entry-server.js'), `
    import { renderRoute } from '@mikata/kit/server';
    export const routes = [{ path: '/', lazy: () => import('./Broken.js') }];
    export const render = (ctx) => renderRoute(routes, ctx);`);
  const run = (verifyHydration?: boolean) => build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [mikataKit({ prerender: { notFoundHtml: false, verifyHydration } })],
    // Bundled from source, as a linked package is in the docs build.
    ssr: { noExternal: true },
    define: { __DEV__: 'false' },
    resolve: {
      alias: [
        { find: /^@mikata\/([a-z-]+)\/([a-z-]+)$/, replacement: `${packages}/$1/src/$2.ts` },
        { find: /^@mikata\/([a-z-]+)$/, replacement: `${packages}/$1/src/index.ts` },
      ],
    },
    build: { ssr: 'src/entry-server.js', outDir: 'dist/server' },
  });
  await expect(run()).rejects.toThrow('Prerender failed');
  const logged = vi.mocked(console.error).mock.calls.map((args) => args.join(' ')).join('\n');
  expect(logged).toContain('hydration verify failed');

  await run(false);
  expect(readFileSync(join(root, 'dist/static/index.html'), 'utf8')).toContain('<main><p>a</p></main>');
}, 30000);
