// @vitest-environment node
/**
 * The DevTools panel asks the plugin to open the source of a stack frame,
 * which has the URL and the position of the compiled module.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mikata from '../src/index';

/** Without keep-alive: both servers can get the same port. */
const get = (url: string) => fetch(url, { headers: { connection: 'close' } });

const APP = `import { signal } from '@mikata/reactivity';

export function App() {
  const view = (
    <main>
      <h1>Title</h1>
      <p>{1 + 1}</p>
    </main>
  );
  const [count] = signal(0);
  return view;
}
`;

describe.each(['/', '/base/'])('source links with base %s', (base) => {
  let root: string;
  let server: ViteDevServer;
  let origin: string;
  /** The `file` Vite would open in the editor. */
  let opened: string | null = null;

  beforeAll(async () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'mikata-open-source-')));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/App.tsx'), APP);
    writeFileSync(join(root, 'src/plain.js'), 'export const a = 1;\nexport const b = 2;\n');
    writeFileSync(join(root, 'stub.js'), 'export {};\n');
    server = await createServer({
      root,
      base,
      configFile: false,
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      optimizeDeps: { noDiscovery: true },
      resolve: { alias: [{ find: /^@mikata\/.*/, replacement: join(root, 'stub.js') }] },
      plugins: [
        mikata(),
        {
          name: 'capture-editor',
          configureServer(s) {
            s.middlewares.use((req, res, next) => {
              if (!req.url?.startsWith(`${base}__open-in-editor?`)) return next();
              opened = new URL(req.url, 'http://localhost').searchParams.get('file');
              res.end();
            });
          },
        },
      ],
    });
    await server.listen();
    origin = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await server?.close();
    rmSync(root, { recursive: true, force: true });
  });

  async function open(url: string, line: number, column: number): Promise<number> {
    opened = null;
    const query = new URLSearchParams({ url, line: String(line), column: String(column) });
    return (await get(`${origin}/__mikata-open-source?${query}`)).status;
  }

  function position(): { file: string; line: number } {
    const [, file, line] = /^(.*?):(\d+):\d+$/.exec(opened!)!;
    return { file: resolve(file), line: Number(line) };
  }

  it('opens the original line of a compiled module', async () => {
    const url = `${origin}${base}src/App.tsx`;
    const code = (await (await get(url)).text()).split('\n');
    const line = code.findIndex((text) => text.includes('= signal(0')) + 1;
    const original = APP.split('\n').findIndex((text) => text.includes('= signal(0')) + 1;
    expect(line).not.toBe(original);

    expect(await open(url, line, code[line - 1].indexOf('signal(0') + 1)).toBe(204);
    expect(position()).toEqual({ file: join(root, 'src/App.tsx'), line: original });
  });

  it('still finds it after an edit dropped the compiled module', async () => {
    const url = `${origin}${base}src/App.tsx`;
    await get(url);
    server.moduleGraph.invalidateAll();
    expect(await open(url, 1, 1)).toBe(204);
    expect(opened).toContain('App.tsx');
  });

  it('keeps the line of a module that is served as it is', async () => {
    const url = `${origin}${base}src/plain.js`;
    await get(url);
    expect(await open(url, 2, 1)).toBe(204);
    expect(position()).toEqual({ file: join(root, 'src/plain.js'), line: 2 });
  });

  it('refuses what is not a loaded module', async () => {
    writeFileSync(join(root, 'secret.txt'), 'x');
    for (const url of [`${origin}${base}secret.txt`, join(root, 'secret.txt'), 'nonsense', '']) {
      expect(await open(url, 1, 1)).toBe(404);
      expect(opened).toBeNull();
    }
  });
});
