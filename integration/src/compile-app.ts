/** Compiles a JSX expression and runs it on the client, the server and through hydration. */
import ts from 'typescript';
import mikata from '@mikata/compiler';
import { hydrate, render } from '@mikata/runtime';
import * as runtime from '@mikata/runtime';
import * as reactivity from '@mikata/reactivity';
import { renderToString } from '@mikata/server';

/**
 * Returns a component for `jsx` with `scope` available by name. Compiled
 * templates belong to the document they were created in, so the module is
 * evaluated on every call: once per environment.
 */
export function compileApp(jsx: string, scope: Record<string, unknown>): () => Node {
  const plugin = mikata() as any;
  plugin.config({}, { command: 'build' });
  const { code } = plugin.transform(`export function App() { return ${jsx}; }`, '/app/App.tsx');
  const js = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const require = (id: string) => (id === '@mikata/runtime' ? runtime : reactivity);
  return () => {
    const exports: { App?: () => Node } = {};
    new Function('exports', 'require', ...Object.keys(scope), js)(
      exports, require, ...Object.values(scope),
    );
    return exports.App!();
  };
}

export interface Mounted { container: HTMLElement; dispose: () => void }

export function mountClient(app: () => Node): Mounted {
  const container = document.createElement('div');
  return { container, dispose: render(app, container) };
}

/** Render on the server, parse the HTML as a browser would, then hydrate it. */
export async function mountHydrated(app: () => Node): Promise<Mounted & { serverHtml: string }> {
  const { html } = await renderToString(app);
  const container = document.createElement('div');
  container.innerHTML = html;
  return { container, serverHtml: html, dispose: hydrate(app, container) };
}
