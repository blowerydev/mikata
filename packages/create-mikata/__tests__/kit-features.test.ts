import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scaffold } from '../src/scaffold';
import type { Feature } from '../src/types';

let cwd: string;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'create-mikata-'));
  vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(cwd, { recursive: true, force: true });
});

async function create(features: Feature[]): Promise<(path: string) => string> {
  const result = await scaffold({ name: 'app', features, pm: 'pnpm' });
  expect(result).toMatchObject({ ok: true });
  return (path) => {
    const file = join(cwd, 'app', path);
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
  };
}

describe('kit scaffolds', () => {
  it('wires every selected feature into the route tree', async () => {
    const read = await create([
      'kit', 'ui', 'icons', 'form', 'i18n', 'store', 'persist', 'tailwind', 'testing',
    ]);

    const home = read('src/routes/index.tsx');
    expect(home).toContain('export default function Home()');
    for (const used of ['createIcon(Star', 'createQuery(', 'persistedSignal(', '<ContactForm />', 'useI18n<']) {
      expect(home).toContain(used);
    }
    const layout = read('src/routes/_layout.tsx');
    expect(layout).toContain('<ThemeProvider>');
    expect(layout).toContain('provideI18n(createAppI18n())');
    expect(read('src/i18n.ts')).toContain('export const createAppI18n');
    expect(read('src/i18n.ts')).not.toContain('export const i18n');
    expect(read('src/index.css')).toBe('@import "@mikata/ui/styles.css";\n@import "tailwindcss";\n');
    expect(read('vite.config.ts')).toContain(`mikataKit({ css: '/src/index.css' })`);
    expect(read('src/app.test.ts')).toContain('Hello World');
    expect(read('src/main.tsx') + read('src/App.tsx')).toBe('');
  });

  it('keeps the plain pages when no feature needs wiring', async () => {
    const read = await create(['kit', 'testing']);
    expect(read('src/routes/index.tsx')).toContain('This page was rendered on the server');
    expect(read('src/routes/_layout.tsx')).toContain('routeOutlet()');
    expect(read('src/index.css')).toBe('');
    expect(read('vite.config.ts')).toContain('mikataKit(),');
    expect(read('src/app.test.ts')).toContain('Hello, Mikata Kit!');
  });
});

describe('client-only scaffolds', () => {
  it('names the file that holds the demo in the edit hint', async () => {
    const read = await create(['router']);
    expect(read('src/pages/Home.tsx')).toContain('Edit src/pages/Home.tsx');
  });

  it('shares one i18n instance', async () => {
    const read = await create(['i18n']);
    expect(read('src/i18n.ts')).toContain('export const i18n = createI18n(options)');
    expect(read('src/i18n.ts')).not.toContain('createAppI18n');
    expect(read('src/main.tsx')).toContain(`import { i18n } from './i18n'`);
  });
});
