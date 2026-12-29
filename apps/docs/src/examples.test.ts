// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import mikata from '@mikata/compiler';
import { transformWithEsbuild } from 'vite';
import { parsePage } from '../docs-plugin';
import { PACKAGE_DOCS } from '../package-docs';

interface Snippet { file: string; code: string; lang: string }

const repo = resolve(process.cwd(), '../..');
const routes = join(process.cwd(), 'src/routes');

function markdownSnippets(file: string): Snippet[] {
  const source = readFileSync(join(repo, file), 'utf8').replaceAll('\r\n', '\n');
  return [...source.matchAll(/^```(tsx|ts|jsx|js)\n([\s\S]*?)^```/gm)]
    .map(([, lang, code]) => ({ file, lang, code }));
}

const siteSnippets: Snippet[] = [
  ...readdirSync(routes, { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.tsx'))
    .flatMap(file => parsePage(readFileSync(join(routes, file), 'utf8'), file).examples
      .map(({ code, lang }) => ({ file, code, lang }))),
  ...PACKAGE_DOCS.map(pkg => ({
    file: 'package-docs.ts (' + pkg.slug + ')', code: pkg.example, lang: pkg.exampleLang ?? 'tsx',
  })),
].filter(({ lang }) => ['tsx', 'jsx', 'ts', 'js'].includes(lang));

const snippets = [
  ...siteSnippets,
  ...markdownSnippets('README.md'),
  ...markdownSnippets('packages/kit/README.md'),
  // Blocks that show mistakes on purpose are labelled.
  ...markdownSnippets('apps/docs/llms-core.md').filter(({ code }) => !/\/\/ (WRONG|Error):?/.test(code)),
  ...markdownSnippets('llms.txt').filter(({ code }) => !/\/\/ (WRONG|Error):?/.test(code)),
  ...markdownSnippets('skills/mikata/SKILL.md').filter(({ code }) => !/\/\/ (WRONG|Error):?/.test(code)),
];

/** Map every published entry point to the type declarations it was built with. */
function packageTypePaths(): Record<string, string[]> {
  const paths: Record<string, string[]> = {};
  for (const dir of readdirSync(join(repo, 'packages'))) {
    const manifest = join(repo, 'packages', dir, 'package.json');
    if (!existsSync(manifest)) continue;
    const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
    for (const [subpath, target] of Object.entries<{ types?: string }>(pkg.exports ?? {})) {
      if (!target?.types) continue;
      paths[pkg.name + subpath.slice(1)] = [join(repo, 'packages', dir, target.types)];
    }
  }
  return paths;
}

/**
 * Declares what these packages export as globals, so a fragment that leaves
 * its imports out is still checked against the real types.
 */
function globalExports(paths: Record<string, string[]>): string {
  const packages = ['mikata', '@mikata/persist', '@mikata/ui', '@mikata/testing'];
  const program = ts.createProgram(packages.map(name => paths[name][0]), {
    module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true,
  });
  const checker = program.getTypeChecker();
  const lines = new Map<string, string>();
  for (const name of packages) {
    const module = checker.getSymbolAtLocation(program.getSourceFile(paths[name][0])!)!;
    for (const symbol of checker.getExportsOfModule(module)) {
      const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      // `Text` and `Image` are also DOM globals; those need an import.
      if (!(target.flags & ts.SymbolFlags.Value) || symbol.name in { Text: 1, Image: 1 } || lines.has(symbol.name)) continue;
      lines.set(symbol.name, `const ${symbol.name}: typeof import('${name}').${symbol.name};`);
    }
  }
  return `declare global {\n${[...lines.values()].join('\n')}\n}\nexport {};\n`;
}

// Guides use fragments, so names and local modules defined elsewhere in an app
// are allowed to be missing. Anything imported from a package must be real.
function isPlaceholder({ code, messageText }: ts.Diagnostic): boolean {
  if (code === 2304 || code === 2552) return true;
  // 7016 replaces 2307 when a sample's relative path happens to hit a local build.
  return (code === 2307 || code === 7016)
    && /^Cannot find module '[./]|^Could not find a declaration file for module '[./]/
      .test(ts.flattenDiagnosticMessageText(messageText, ''));
}

function typeErrors(samples: Snippet[]): string[] {
  const sources = new Map<string, { source: string; from: Snippet }>();
  samples.forEach((from, i) => {
    const name = resolve('src', `__snippet_${i}.${from.lang.endsWith('x') ? 'tsx' : 'ts'}`).replaceAll('\\', '/');
    sources.set(name, { source: from.code + '\nexport {};\n', from });
  });
  const ambient = resolve('src', '__snippet_env.d.ts').replaceAll('\\', '/');
  const globals = resolve('src', '__snippet_globals.d.ts').replaceAll('\\', '/');
  const globalSource = globalExports(packageTypePaths());
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    jsx: ts.JsxEmit.Preserve,
    jsxImportSource: 'mikata',
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: ['node'],
    typeRoots: [join(repo, 'packages/kit/node_modules/@types')],
    paths: packageTypePaths(),
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  // Optional peer libraries and Vite virtual modules the examples refer to.
  const virtual = `
    declare module '*.css';
    declare module 'zod';
    declare module 'typescript-eslint';
    declare module 'lucide';
    declare module 'valibot';
    declare module '*?raw';
  `;
  const read = (name: string) => name === ambient ? virtual
    : name === globals ? globalSource : sources.get(name)?.source;
  host.fileExists = name => read(name) !== undefined || fileExists(name);
  host.readFile = name => read(name) ?? readFile(name);
  host.getSourceFile = (name, target, ...rest) => {
    const source = read(name);
    return source === undefined
      ? getSourceFile(name, target, ...rest)
      : ts.createSourceFile(name, source, target, true);
  };
  const env = resolve('src/mikata-env.d.ts');
  const program = ts.createProgram([...sources.keys(), ambient, globals, env], options, host);
  return [...sources].flatMap(([name, { from }]) => {
    const file = program.getSourceFile(name)!;
    return [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)]
      .filter(diagnostic => !isPlaceholder(diagnostic))
      .map(({ code, messageText, start = 0 }) => {
        const line = file.text.split('\n')[file.getLineAndCharacterOfPosition(start).line].trim();
        return `${from.file} | ${line} | TS${code}: ${ts.flattenDiagnosticMessageText(messageText, ' ')}`;
      });
  });
}

describe('displayed examples', () => {
  it('compile', async () => {
    expect(siteSnippets.length).toBeGreaterThan(90);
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

  it('type-check against the published package types', () => {
    expect(typeErrors(snippets)).toEqual([]);
  }, 60000);

  it('reports a wrong option, so the check cannot pass by resolving to any', () => {
    const errors = typeErrors([{
      file: 'probe', lang: 'ts',
      code: `import { persistedSignal } from '@mikata/persist';\npersistedSignal('k', 0, { syncTabs: true });`,
    }]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('syncTabs');
  }, 60000);
});
