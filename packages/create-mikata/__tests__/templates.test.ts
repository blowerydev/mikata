import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { createI18n } from '@mikata/i18n';
import { fillMikataVersions } from '../src/scaffold';

const templates = resolve(__dirname, '..', 'templates');

function templateManifests(): Array<[string, Record<string, Record<string, string>>]> {
  const files = [join(templates, 'base', '_package.json')];
  for (const feat of readdirSync(join(templates, 'features'))) {
    const file = join(templates, 'features', feat, 'feature.json');
    if (existsSync(file)) files.push(file);
  }
  return files.map((file) => [file, JSON.parse(readFileSync(file, 'utf8'))]);
}

describe('i18n feature template', () => {
  // The template imports from `mikata`, which isn't installed here, so
  // evaluate it with the real i18n package in its place.
  function loadTemplate(): { i18n: ReturnType<typeof createI18n> } {
    const file = join(templates, 'features', 'i18n', 'src', 'i18n.ts');
    const js = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText;
    const exports = {} as { i18n: ReturnType<typeof createI18n> };
    new Function('exports', 'require', js)(exports, () => ({ createI18n }));
    return exports;
  }

  it.each([
    ['en', 'Hello World', '1 item', '3 items'],
    ['fr', 'Bonjour World', '1 article', '3 articles'],
  ])('fills in every placeholder in %s', async (locale, greeting, one, many) => {
    const { i18n } = loadTemplate();
    await i18n.setLocale(locale);
    const t = i18n.t as (key: string, params?: Record<string, unknown>) => string;
    expect(t('greeting', { name: 'World' })).toBe(greeting);
    expect(t('items', { count: 1 })).toBe(one);
    expect(t('items', { count: 3 })).toBe(many);
  });
});

describe('template dependency versions', () => {
  it('lists every Mikata package as a workspace:^ placeholder', () => {
    for (const [file, manifest] of templateManifests()) {
      for (const key of ['dependencies', 'devDependencies', 'deps', 'devDeps']) {
        for (const [name, version] of Object.entries(manifest[key] ?? {})) {
          if (name !== 'mikata' && !name.startsWith('@mikata/')) continue;
          expect({ file, name, version }).toEqual({ file, name, version: 'workspace:^' });
        }
      }
    }
  });

  it('fills placeholders with the scaffolder range and leaves others alone', () => {
    expect(
      fillMikataVersions({ mikata: 'workspace:^', vite: '^6.0.0' }, '^1.2.3'),
    ).toEqual({ mikata: '^1.2.3', vite: '^6.0.0' });
    expect(fillMikataVersions(undefined, '^1.2.3')).toBeUndefined();
  });
});
