import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Deployment', section: 'App Framework', order: 10 };

const staticConfig = await highlight(
  `// vite.config.ts
mikataKit({
  prerender: {
    outDir: 'dist/static',
    clientDir: 'dist/client',
    notFoundHtml: true,
  },
})`,
  'ts',
);

const nodeServer = await highlight(
  `// server.js
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequestHandler } from '@mikata/kit/adapter-node';
import * as serverEntry from './dist/server/entry-server.js';

const handler = createRequestHandler({
  clientDir: fileURLToPath(new URL('./dist/client', import.meta.url)),
  serverEntry,
  // Turn on only behind a proxy that overwrites X-Forwarded-Host and
  // X-Forwarded-Proto. Otherwise clients can forge request.url.
  // trustProxy: true,
});

createServer(handler).listen(Number(process.env.PORT) || 3000);`,
  'js',
);

const edgeHandler = await highlight(
  `// worker.ts (Cloudflare Workers with an ASSETS binding)
import { createFetchHandler } from '@mikata/kit/adapter-edge';
import template from './dist/client/index.html?raw';
import * as serverEntry from './dist/server/entry-server.js';

const handler = createFetchHandler({ template, serverEntry });

export default {
  async fetch(request: Request, env: { ASSETS: { fetch(request: Request): Promise<Response> } }) {
    // Try the built assets first. Page requests fall through to Kit.
    const asset = await env.ASSETS.fetch(request);
    return asset.status === 404 ? handler(request) : asset;
  },
};`,
  'ts',
);

export default function Deployment() {
  useMeta({
    title: 'Deployment - Mikata Kit',
    description: 'Deploy Mikata Kit apps to static hosts, Node servers, and edge runtimes.',
  });

  return (
    <article>
      <h1>Deployment</h1>
      <p>
        Choose the deployment shape from the features your app needs. Static
        hosts are ideal for prerendered pages, Node is the most complete server
        target, and edge runtimes fit Fetch-style deployments.
      </p>

      <h2>Static hosts</h2>
      <p>
        Enable prerendering and publish <code>dist/static</code>. This works for
        GitHub Pages, Netlify static output, Cloudflare Pages static output, and
        any host that serves files.
      </p>
      <CodeBlock html={staticConfig} />
      <ul>
        <li>Use <code>getStaticPaths()</code> for dynamic routes.</li>
        <li>API routes and server actions need a server runtime.</li>
        <li>Emit <code>404.html</code> when the host supports static not-found pages.</li>
      </ul>

      <h2>Node server</h2>
      <p>
        Use the Node adapter when you need SSR, API routes, form actions,
        redirects, cookies, or server-only dependencies. The adapter serves
        built client assets and dispatches dynamic requests through Kit.
      </p>
      <CodeBlock html={nodeServer} />
      <p>
        Request bodies are limited to 1 MiB. Raise <code>maxBodyBytes</code>{' '}
        for larger uploads. Set <code>MIKATA_CSRF_SECRET</code> to one value
        shared by every instance, otherwise form submissions fail after a
        restart or when another instance receives them.
      </p>

      <h2>Edge runtime</h2>
      <p>
        Use the edge adapter for platforms that call a Fetch handler. The
        platform should serve static assets; the adapter handles SSR, API
        dispatch, enhanced forms, redirects, and cookies for dynamic requests.
        It reads no files, so bundle the built <code>index.html</code> as a
        string.
      </p>
      <CodeBlock html={edgeHandler} />
      <p>
        Kit's server renderer and session helper import{' '}
        <code>node:crypto</code>, so the host must provide that module. On
        Cloudflare Workers, enable the <code>nodejs_compat</code> flag. Exclude
        the built <code>index.html</code> from the asset binding, or requests
        for <code>/</code> receive the empty template. Your host sets its own
        body size limit; the edge adapter does not add one.
      </p>

      <h2>Host checklist</h2>
      <table>
        <thead>
          <tr>
            <th>Need</th>
            <th>Recommended target</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Marketing site or docs</td>
            <td>Prerendered static output.</td>
          </tr>
          <tr>
            <td>Login, sessions, mutations</td>
            <td>Node or edge runtime.</td>
          </tr>
          <tr>
            <td>Server-only Node libraries</td>
            <td>Node runtime.</td>
          </tr>
          <tr>
            <td>Global low-latency SSR</td>
            <td>Edge runtime, if it provides node:crypto and your dependencies are Fetch-compatible.</td>
          </tr>
        </tbody>
      </table>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/app/ssr-ssg">SSR, SSG, adapters</Link> explains the render
          modes behind each recipe.
        </li>
        <li>
          <Link to="/start/project-structure">Project structure</Link> shows
          the generated entry files for Kit apps.
        </li>
      </ul>
    </article>
  );
}
