/**
 * The plugin's `__DEV__` define follows Vite's mode unless `dev` is set.
 */
import { describe, it, expect } from 'vitest';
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
