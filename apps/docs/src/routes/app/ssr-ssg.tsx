import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'SSR, SSG, adapters', section: 'App Framework', order: 9 };

const serverEntry = await highlight(
  `// src/entry-server.tsx
import { renderRoute, type KitMiddleware } from '@mikata/kit/server';
import * as manifest from 'virtual:mikata-routes';

// Optional middleware wraps API dispatch and SSR page rendering.
export const handle: KitMiddleware = async (ctx, next) => {
  ctx.locals.requestId = crypto.randomUUID();
  const res = await next();
  const headers = new Headers(res.headers);
  headers.set('x-request-id', String(ctx.locals.requestId));
  return new Response(res.body, { status: res.status, headers });
};

export function render(ctx: {
  url: string;
  request?: Request;
  cookieHeader?: string | null;
  locals?: Record<string, unknown>;
}) {
  return renderRoute(manifest, ctx);
}

// The prerenderer walks \`routes\`; the adapters and the dev server
// dispatch \`apiRoutes\` before rendering a page.
export const { routes, apiRoutes } = manifest;`,
  'tsx',
);

const htmlTemplate = await highlight(
  `<!-- index.html -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <!--mikata-head-->
  </head>
  <body>
    <div id="root"><!--ssr-outlet--></div>
    <script type="module" src="/src/entry-client.tsx"></script>
  </body>
</html>`,
  'html',
);

const prerenderScript = await highlight(
  `// scripts/prerender.mjs, run after both Vite builds
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { prerender } from '@mikata/kit/prerender';
import * as serverEntry from '../dist/server/entry-server.js';

await prerender({
  template: await readFile('dist/client/index.html', 'utf8'),
  clientDir: resolve('dist/client'),
  outDir: resolve('dist/static'),
  serverEntry,
  routes: serverEntry.routes,
  paths: ['/preview/launch'],
});`,
  'js',
);

const clientEntry = await highlight(
  `// src/entry-client.tsx
import { mount } from '@mikata/kit/client';
import * as manifest from 'virtual:mikata-routes';

mount(manifest, document.getElementById('root')!);`,
  'tsx',
);

const pathsExample = await highlight(
  `// src/routes/blog/[slug].tsx
export async function getStaticPaths() {
  const posts: { slug: string }[] = await getPosts();
  return posts.map((post) => ({ slug: post.slug }));
}`,
  'tsx',
);

const viteExample = await highlight(
  `mikataKit({
  // Path without an extension. This is the default.
  ssr: { entry: 'src/entry-server' },
  prerender: {
    outDir: 'dist/static',
    clientDir: 'dist/client',
    fallback: 'error',
  },
})`,
  'ts',
);

const stringEmitterExample = await highlight(
  `import { escapeText, renderToStaticString } from '@mikata/server';

export function renderRows(rows: Array<{ label: string }>) {
  return renderToStaticString(() => {
    let html = '<ul>';
    for (const row of rows) {
      html += \`<li>\${escapeText(row.label)}</li>\`;
    }
    return html + '</ul>';
  });
}`,
  'ts',
);

export default function SsrSsg() {
  useMeta({
    title: 'SSR, SSG, and adapters - Mikata Kit',
    description: 'Render Mikata Kit apps on the server, prerender static pages, and deploy adapters.',
  });

  return (
    <article>
      <h1>SSR, SSG, adapters</h1>
      <p>
        Kit can render routes per request, prerender them to static HTML during
        build, or do both in the same project. The same generated route manifest
        powers each mode.
      </p>

      <h2>Server rendering</h2>
      <p>
        <code>renderRoute()</code> resolves the matched route modules, runs
        mutating actions when needed, runs matched loaders, collects metadata,
        and returns HTML plus serialized route state.
      </p>
      <CodeBlock html={serverEntry} />
      <p>
        Pass the whole manifest, not just its <code>routes</code>. It also
        carries the not-found page and Vite's <code>base</code>. The HTML
        template needs two markers. Kit puts head tags at{' '}
        <code>&lt;!--mikata-head--&gt;</code> (or before{' '}
        <code>&lt;/head&gt;</code> if it is missing) and the page at{' '}
        <code>&lt;!--ssr-outlet--&gt;</code>.
      </p>
      <CodeBlock html={htmlTemplate} />

      <h2>Streaming SSR &amp; concurrent requests</h2>
      <p>
        <code>renderToString()</code> uses <code>AsyncLocalStorage</code> when
        available so concurrent SSR requests resolve async queries in parallel
        without blocking one another. For streaming responses,{' '}
        <code>renderToStream(component, options?)</code> returns a Web{' '}
        <code>ReadableStream&lt;Uint8Array&gt;</code> that flushes the unwrapped
        static shell and initial <code>&lt;Suspense&gt;</code> fallbacks
        immediately, then streams each <code>&lt;Suspense&gt;</code> boundary
        out-of-order as its own queries settle followed by the hydration state
        script.
      </p>

      <h2>Server middleware</h2>
      <p>
        Export an optional <code>handle</code> function (typed{' '}
        <code>KitMiddleware</code>) from <code>entry-server.tsx</code> — or pass{' '}
        <code>middleware</code> to <code>createRequestHandler()</code> /{' '}
        <code>createFetchHandler()</code> — to inspect requests, populate{' '}
        <code>ctx.locals</code> (forwarded to loaders, actions, and API routes),
        short-circuit auth redirects, or add response headers across Node, Edge,
        and dev servers. Both CSRF and signed cookie sessions use runtime-agnostic
        crypto with no <code>node:crypto</code> dependency.
      </p>

      <h2>String emitters</h2>
      <p>
        <code>renderToStaticString()</code> is the fast path for{' '}
        <code>@mikata/compiler</code> builds using{' '}
        <code>generate: 'ssr'</code> or custom renderers that emit escaped HTML
        strings directly. It bypasses the DOM shim, query collection, and
        hydration verification while keeping the SSR runtime flag active during
        the render. Use <code>renderToString()</code> when you need DOM-shim
        component SSR, query collection, or hydration verification. Its HTML
        does not mark where each dynamic part starts and ends, so it suits
        pages without client code: <code>hydrate()</code> builds some of its
        elements again, and reports that in development.{' '}
        <code>renderToString()</code> writes those marks, also with{' '}
        <code>generate: 'ssr'</code>. Use{' '}
        <code>escapeText()</code> and <code>escapeAttr()</code> whenever
        hand-written string output includes user data.
      </p>
      <CodeBlock html={stringEmitterExample} />

      <h2>Hydration</h2>
      <p>
        The client entry mounts the generated manifest into the server-rendered
        root. Loader data, action data, route errors, CSRF state, and head state
        are reconnected before interactive navigation begins.
      </p>
      <CodeBlock html={clientEntry} />
      <p>
        <code>mount()</code> takes the client router options, such as{' '}
        <code>beforeNavigate</code>, <code>scrollBehavior</code>, and{' '}
        <code>errorFallback</code>, plus two of its own.{' '}
        <code>hydrate: false</code> renders from scratch.{' '}
        <code>defer</code> delays hydration: <code>'css'</code> waits for
        stylesheets, <code>'load'</code> for the window load event,{' '}
        <code>'idle'</code> for an idle period, and an async function for
        anything else. The returned <code>ready</code> promise settles when the
        page is interactive.
      </p>
      <p>
        If the client renders something else than the server did, hydration
        repairs the page. In development it also logs a warning that says where
        and how the two differ. The usual causes are dates, random values and
        checks for the browser. Differing attributes are repaired without a
        warning.
      </p>
      <p>
        JSX passed in a prop, as in{' '}
        <code>{'<Card title={<input />}>'}</code>, does not reuse the
        server&apos;s elements. It is built again, so text typed into it before
        hydration, focus and playing media start over. Pass it as children to
        keep them. The content of a <code>Modal</code> or <code>Drawer</code>{' '}
        that starts open is not in the server&apos;s HTML.
      </p>

      <h2>Static generation</h2>
      <p>
        The prerenderer discovers route leaves and renders concrete URLs to{' '}
        <code>dist/static</code>. Static routes are discovered automatically.
        Parametric routes need <code>getStaticPaths()</code> or explicit paths
        in plugin config.
      </p>
      <CodeBlock html={pathsExample} />
      <p>
        Prerendering normally runs at the end of the server build. Use{' '}
        <code>@mikata/kit/prerender</code> directly when a separate script
        decides which URLs to write.
      </p>
      <CodeBlock html={prerenderScript} />

      <h2>Plugin options</h2>
      <p>
        Configure SSR and prerendering in <code>mikataKit()</code>. The default
        output pairs a client build with prerendered HTML, but Node and edge
        adapters can render missed or dynamic routes at request time.
      </p>
      <CodeBlock html={viteExample} />

      <h2>Adapter behavior</h2>
      <table>
        <thead>
          <tr>
            <th>Adapter</th>
            <th>Use it for</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Node</td>
            <td>Asset serving, SSR, API routes, enhanced forms, body limits, and redirects.</td>
          </tr>
          <tr>
            <td>Edge</td>
            <td>Fetch-style runtimes where the platform serves static assets.</td>
          </tr>
          <tr>
            <td>Static</td>
            <td>Prebuilt HTML and client assets with no server execution.</td>
          </tr>
        </tbody>
      </table>

      <h2>Cache implications</h2>
      <p>
        Prerendered pages can be cached like static files. SSR responses depend
        on request cookies, actions, loaders, and API data, so set cache headers
        in your adapter or hosting layer based on the data each route reads.
      </p>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/app/deployment">Deployment</Link> turns these modes into
          host-specific recipes.
        </li>
        <li>
          <Link to="/app/metadata">Metadata &amp; head</Link> explains how SSR
          head tags are collected.
        </li>
      </ul>
    </article>
  );
}
