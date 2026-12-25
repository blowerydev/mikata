// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { expect, it } from 'vitest';
import mikataKit, { scanRoutes } from '../src/plugin';

it('requires one companion per page', () => {
  expect(() => scanRoutes(['about.loader.js'])).toThrow('Missing page');
  expect(() => scanRoutes(['index.tsx', 'index.loader.js', 'index.loader.ts'])).toThrow('Duplicate');
  expect(() => scanRoutes(['_layout.tsx', '_layout.loader.ts'])).toThrow('Layouts cannot have');
});

it('excludes loader dependencies and API handlers from all client chunks', async () => {
  const root = mkdtempSync(join(process.cwd(), '.mikata-loader-'));
  const routes = join(root, 'src/routes');
  const input = join(root, 'entry.js');
  async function bundle(ssr: boolean) {
    const result = await build({
      root, configFile: false, plugins: [mikataKit()], logLevel: 'silent',
      build: {
        ssr, write: false, minify: false,
        rollupOptions: { input, preserveEntrySignatures: 'strict' },
      },
    });
    return JSON.stringify((Array.isArray(result) ? result : [result]).flatMap(out =>
      'output' in out ? out.output.map(c => c.type === 'chunk' ? c.code : '') : []));
  }
  try {
    mkdirSync(routes, { recursive: true });
    writeFileSync(input, 'export { routes, apiRoutes } from "virtual:mikata-routes"');
    writeFileSync(join(routes, 'index.ts'), `
      import type { load } from './index.loader';
      export default function page() { return "VISIBLE_PAGE" }
    `);
    writeFileSync(join(routes, '_db.ts'), 'export const db = () => "PRIVATE_DATABASE"');
    writeFileSync(join(routes, 'index.loader.ts'), 'export { db as load } from "./_db"');
    writeFileSync(join(routes, 'api.ts'), 'export function GET() { return "PRIVATE_API" }');
    const browser = await bundle(false);
    expect(browser).toContain('VISIBLE_PAGE');
    expect(browser).toContain('serverOnly');
    expect(browser).not.toMatch(/PRIVATE_|index\.loader/);
    const server = await bundle(true);
    expect(server).toContain('PRIVATE_DATABASE');
    expect(server).toContain('PRIVATE_API');
    writeFileSync(input, 'export { load } from "./src/routes/index.loader"');
    await expect(bundle(false)).rejects.toThrow(/Server loaders cannot be imported/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 20000);
