/**
 * The plugin's `__DEV__` define follows Vite's mode unless `dev` is set.
 */
import { parse } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import mikata from '../src/index';

function devDefine(options: Parameters<typeof mikata>[0], env: { command: string; mode: string }): string {
  const plugin = mikata(options) as any;
  return plugin.config({}, env).define.__DEV__;
}

describe('mikata() dev default', () => {
  it('is off for production builds', () => {
    expect(devDefine({}, { command: 'build', mode: 'production' })).toBe('false');
  });

  it('is on for the dev server and non-production modes', () => {
    expect(devDefine({}, { command: 'serve', mode: 'development' })).toBe('true');
    expect(devDefine({}, { command: 'build', mode: 'staging' })).toBe('true');
  });

  it('honours an explicit dev option', () => {
    expect(devDefine({ dev: true }, { command: 'build', mode: 'production' })).toBe('true');
    expect(devDefine({ dev: false }, { command: 'serve', mode: 'development' })).toBe('false');
  });
});

describe('mikata() transform', () => {
  const source = 'const [count, setCount] = signal(0);\nexport const el = <p>{count()}</p>;';

  function compile(mode: string) {
    const plugin = mikata() as any;
    plugin.config({}, { command: 'build', mode });
    return plugin.transform(source, 'src/App.tsx').code as string;
  }

  it('labels signals in development only', () => {
    expect(compile('development')).toContain('signal(0, "count")');
    expect(compile('production')).toContain('signal(0)');
  });

  it('finds its Babel plugins from any working directory', () => {
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(parse(process.cwd()).root);
    try {
      expect(compile('production')).toContain('_template');
    } finally {
      cwd.mockRestore();
    }
  });
});
