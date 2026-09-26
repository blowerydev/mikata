import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
