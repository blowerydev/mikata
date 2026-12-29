/** Every public value a package exports is mentioned in the docs, or listed here as internal. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { readComponentDocs } from '../ui-props';

const root = join(import.meta.dirname, '../../..');

/** Exported for other Mikata packages and generated code, not for apps. */
const internal = new Set([
  // Reactivity, runtime, and store SSR plumbing
  'setCurrentScope', 'recordEffectRun', 'suppressLeakTracking', 'adoptElement', 'isHydrating',
  'disposeComponent', 'SUSPENSE_CONTEXT_KEY', 'createSSRRegistry', 'hasPendingSSRQueries',
  // Kit: module generation, stores behind the provide* functions, names shared by client and server
  'extractNavExport', 'generateManifestModule', 'generateNavModule', 'resolveManifestArgument',
  'createLoaderStore', 'createActionStore', 'createCollectMetaRegistry', 'createDomMetaRegistry',
  'FormContext', 'CsrfContext', 'generateCsrfToken', 'LOADER_DATA_GLOBAL', 'ACTION_DATA_GLOBAL',
  'CSRF_GLOBAL', 'CSRF_COOKIE_NAME', 'FORM_SUBMIT_HEADER', 'MANAGED_ATTR', 'loaderDataKey',
]);

function docsText(): string {
  const routes = join(import.meta.dirname, 'routes');
  const pages = readdirSync(routes, { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.tsx')).map(name => readFileSync(join(routes, name), 'utf8'));
  const components = readComponentDocs(join(root, 'packages/ui/src'))
    .flatMap(group => group.components.map(component => component.name));
  return [...pages, readFileSync(join(root, 'apps/docs/package-docs.ts'), 'utf8'), ...components].join('\n');
}

/** Import path and type declarations of every package entry point. */
function entryPoints(): [string, string][] {
  return readdirSync(join(root, 'packages')).flatMap(dir => {
    const manifest = join(root, 'packages', dir, 'package.json');
    if (!existsSync(manifest)) return [];
    const { name, exports = {} } = JSON.parse(readFileSync(manifest, 'utf8'));
    return Object.entries<any>(exports).flatMap(([subpath, target]): [string, string][] => {
      const types = target.types ?? target.import?.types;
      return types ? [[name + subpath.slice(1), join(root, 'packages', dir, types)]] : [];
    });
  });
}

it('documents every public export', () => {
  const entries = entryPoints();
  const program = ts.createProgram(entries.map(([, file]) => file), {
    module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true,
  });
  const checker = program.getTypeChecker();
  const words = new Set(docsText().match(/[\w$]+/g));
  const missing: string[] = [];
  let checked = 0;
  for (const [name, file] of entries) {
    const source = program.getSourceFile(file);
    expect(source, `${name} is not built: run pnpm build`).toBeDefined();
    const module = checker.getSymbolAtLocation(source!);
    for (const symbol of module ? checker.getExportsOfModule(module) : []) {
      const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      if (!(target.flags & ts.SymbolFlags.Value) || /^_|^default$/.test(symbol.name)) continue;
      checked++;
      if (!internal.has(symbol.name) && !words.has(symbol.name)) missing.push(`${name}: ${symbol.name}`);
    }
  }
  expect(checked).toBeGreaterThan(300);
  expect(missing).toEqual([]);
}, 60000);
