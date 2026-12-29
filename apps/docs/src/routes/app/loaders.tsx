import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';
import { Callout } from '../../components/Callout';

export const nav = { title: 'Loaders', section: 'App Framework', order: 4 };

const loaderExample = await highlight(
  `// src/routes/users/[id].loader.ts
import type { LoadContext } from '@mikata/kit/loader';
import { db } from '../../db';

export async function load({ params, url, cookies }: LoadContext) {
  const tab = new URL(url, 'https://app.example').searchParams.get('tab') ?? 'overview';
  const theme = cookies.get('theme') ?? 'system';
  const user = await db.users.find(params.id);

  if (!user) throw new Error('User unavailable');
  return { user: { name: user.name }, tab, theme };
}`,
  'ts',
);

const pageExample = await highlight(
  `// src/routes/users/[id].tsx
import { useLoaderData } from '@mikata/kit/loader';
import type { load } from './[id].loader';

export default function UserPage() {
  const data = useLoaderData<typeof load>();
  return <h1>{data()?.user.name}</h1>;
}`,
  'tsx',
);

const errorExample = await highlight(
  `export async function load({ params }: LoadContext) {
  const user = await db.users.find(params.id);

  if (!user) {
    // expose: the message is for the user, so production keeps it.
    throw Object.assign(new Error('User not found'), { expose: true });
  }

  return { user: { name: user.name } };
}`,
  'tsx',
);

export default function Loaders() {
  useMeta({
    title: 'Loaders - Mikata Kit',
    description: 'Fetch route data with Mikata Kit loaders and useLoaderData.',
  });

  return (
    <article>
      <h1>Loaders</h1>
      <p>
        A route module can export <code>load()</code> to fetch data before the
        route renders. The server runs matched loaders for the initial request,
        serializes their results into the HTML, and the client reuses the same
        data during hydration.
      </p>

      <h2>Choosing where data runs</h2>
      <Callout variant="note" title="Keep database credentials in .loader.ts">
        <p>
          A page’s own <code>load</code> runs on the server and in the browser.
          For database access or private credentials, put <code>load</code> in a
          sibling <code>.loader.ts</code> or <code>.loader.js</code> file and use
          a type-only import in the page. Only return fields the visitor can see
          and check authorization on each request.
        </p>
      </Callout>
      <p>
        Pick one loader per page. Layouts can’t have a <code>.loader</code>{' '}
        file; their <code>load</code> can fetch an API route when it runs in
        the browser.
      </p>
      <p>
        During navigation Kit sends a same-origin GET to the page URL with{' '}
        <code>x-mikata-loader: 1</code>. Forward <code>request</code> and{' '}
        <code>cookieHeader</code> to <code>renderRoute</code> and return its
        full result. This requires a live Kit server. Static hosting supports
        universal loaders backed by a browser-accessible service.
      </p>
      <p>
        Use queries for reactive keyed data shared across views, form actions
        for mutations, and API routes for independent HTTP endpoints with their
        own response format.
      </p>

      <h2>Load context</h2>
      <p>
        <code>LoadContext</code> includes route params, the URL string,
        an abort signal and a cookie handle. Loaders can be sync or async and
        should return JSON-serializable data for the client.
      </p>
      <CodeBlock html={loaderExample} />
      <p>Import the loader type in the page to infer the result without bundling database code.</p>
      <CodeBlock html={pageExample} />

      <table>
        <thead>
          <tr>
            <th>Field</th>
            <th>Use</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>signal</code></td>
            <td>Pass to fetch to cancel work when the page is superseded.</td>
          </tr>
          <tr>
            <td>
              <code>params</code>
            </td>
            <td>Dynamic route values such as <code>id</code> or <code>params['*']</code>.</td>
          </tr>
          <tr>
            <td>
              <code>url</code>
            </td>
            <td>The full request URL, including search params.</td>
          </tr>
          <tr>
            <td>
              <code>cookies</code>
            </td>
            <td>A request cookie snapshot with queued writes for server responses.</td>
          </tr>
          <tr>
            <td>
              <code>locals</code>
            </td>
            <td>Per-request locals populated by server middleware (empty object on the client).</td>
          </tr>
        </tbody>
      </table>

      <h2>Reading loader data</h2>
      <p>
        <code>useLoaderData&lt;typeof load&gt;()</code> returns a read signal
        for the current route module. Even when a layout and its index page share
        the same URL path (such as <code>/</code>), each receives its own
        isolated loader data. During client navigation, Kit fetches the new
        route state and updates loader stores without remounting the whole app
        shell.
      </p>

      <h2>Errors</h2>
      <p>
        During initial rendering, Kit records the failure for that route. The server
        responds with a <code>500</code> status for the rendered request, and
        the client rethrows the rehydrated error when the route reads its data.
        During navigation, failed requests show the router’s retry view.
      </p>
      <p>
        Error messages are embedded in the page, so production builds replace
        them with <code>Internal Server Error</code> and log the original on
        the server. Mark an error with <code>expose: true</code> when its
        message is meant for the user.
      </p>
      <CodeBlock html={errorExample} />

      <h2>Redirects</h2>
      <p>
        Current Kit redirects are action-oriented: return <code>redirect()</code>{' '}
        from an <code>action</code> after a form submission. For loader-time
        access control, render an appropriate page state or throw and handle it
        with your route boundary until loader redirects are added.
      </p>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/app/actions">Actions &amp; forms</Link> covers mutations
          and redirect responses.
        </li>
        <li>
          <Link to="/app/sessions">Cookies, sessions, CSRF</Link> shows how to
          read signed session cookies in server code.
        </li>
      </ul>
    </article>
  );
}
