// @vitest-environment node
/**
 * Scaffolds apps with the built create-mikata CLI and runs their own
 * typecheck, tests and lint. Runs against `dist`, so `pnpm build` must have
 * run first. Each app can import only what its package.json lists.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const packages = path.join(root, 'packages');
let workDir: string;

beforeAll(() => {
  workDir = mkdtempSync(path.join(tmpdir(), 'mikata-scaffold-'));
});
afterAll(() => {
  // Removes the links in node_modules, not what they point to.
  rmSync(workDir, { recursive: true, force: true });
});

function run(script: string, args: string[], cwd: string): Promise<{ code: number | null; output: string }> {
  const env: NodeJS.ProcessEnv = { ...process.env, CI: '1', NO_COLOR: '1' };
  // Don't let this test run configure the app's own one.
  for (const key of Object.keys(env)) if (/^(VITE|NODE_ENV|TEST$)/.test(key)) delete env[key];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { cwd, env });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });
}

/** Where the workspace has `name` installed, or undefined. */
function locate(name: string): string | undefined {
  const workspace = path.join(packages, name.replace('@mikata/', ''));
  return [
    ...(name === 'mikata' || name.startsWith('@mikata/') ? [workspace] : []),
    path.join(root, 'node_modules', name),
    path.join(packages, 'kit/node_modules', name),
  ].find(existsSync);
}

async function scaffold(name: string, flags: string[]) {
  const cli = path.join(packages, 'create-mikata/dist/index.js');
  const created = await run(cli, [name, ...flags, '--yes'], workDir);
  expect(created).toMatchObject({ code: 0 });
  const dir = path.join(workDir, name);
  const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
  for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const source = locate(dep);
    if (!source) continue;
    const link = path.join(dir, 'node_modules', dep);
    mkdirSync(path.dirname(link), { recursive: true });
    symlinkSync(realpathSync(source), link, 'junction');
  }
  const bin = (dep: string, file: string) =>
    path.join(path.dirname(createRequire(path.join(dir, 'package.json')).resolve(`${dep}/package.json`)), file);
  return { dir, bin };
}

it.concurrent.each([
  ['minimal', []],
  ['spa', ['--template', 'spa', '--form', '--store', '--eslint']],
  ['full', ['--template', 'full']],
  ['saved', ['--persist', '--i18n', '--testing', '--icons', '--eslint']],
  ['ssr', ['--template', 'ssr', '--eslint', '--form', '--ui']],
  ['ssr-full', ['--template', 'full', '--kit', '--persist']],
])('the %s app typechecks, passes its tests and lints', async (name, flags) => {
  const { dir, bin } = await scaffold(name, flags);
  const checks = [run(bin('typescript', 'lib/tsc.js'), ['--noEmit'], dir)];
  if (name !== 'minimal') {
    checks.push(
      run(bin('vitest', 'vitest.mjs'), ['run'], dir),
      // This rule crashes with the workspace's older typescript-eslint.
      run(bin('eslint', 'bin/eslint.js'), ['src', '--rule', '@typescript-eslint/no-unused-expressions: off'], dir),
    );
  }
  for (const { code, output } of await Promise.all(checks)) {
    expect(code, output).toBe(0);
  }
}, 120_000);
