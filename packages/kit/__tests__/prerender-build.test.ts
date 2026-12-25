// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import mikataKit from '../src/plugin';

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
