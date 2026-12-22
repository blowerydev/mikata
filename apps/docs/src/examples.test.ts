// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import mikata from '@mikata/compiler';
import { transformWithEsbuild } from 'vite';
import { parsePage } from '../docs-plugin';
import { PACKAGE_DOCS } from '../package-docs';

it('compiles the displayed TypeScript, JavaScript and JSX examples', async () => {
  const root = join(process.cwd(), 'src/routes');
  const samples = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.tsx'))
    .flatMap(file => parsePage(readFileSync(join(root, file), 'utf8'), file).examples
      .map(example => ({ file, ...example })));
  const snippets = [
    ...samples,
    ...PACKAGE_DOCS.map(pkg => ({ file: pkg.slug, code: pkg.example, lang: pkg.exampleLang ?? 'tsx' })),
  ].filter(({ lang }) => ['tsx', 'jsx', 'ts', 'js'].includes(lang));
  expect(snippets.length).toBeGreaterThan(90);
  const transform = mikata({ hmr: false }).transform as (source: string, id: string) => { code: string };
  const failures: string[] = [];
  for (const { code, file, lang } of snippets) {
    try {
      const source = lang.endsWith('x') ? transform(code, 'snippet.tsx').code : code;
      await transformWithEsbuild(source, 'snippet.ts', { loader: 'ts' });
    } catch (err) {
      failures.push(file + ' ' + code.slice(0, 40) + ' → ' + String(err).split('\n')[0]);
    }
  }
  expect(failures).toEqual([]);
}, 30000);
