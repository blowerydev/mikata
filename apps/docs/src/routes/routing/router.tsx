import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';
import { Callout } from '../../components/Callout';

export const nav = { title: 'Client router', section: 'Core Concepts', order: 8 };

const setup = await highlight(
  `import { render } from 'mikata';
import { createRouter, defineRoutes, Link, provideRouter, routeOutlet } from '@mikata/router';

const routes = defineRoutes([
  { path: '/', component: () => <h1>Home</h1> },
  {
    path: '/users',
    component: UsersLayout,
    children: [
      { path: '/', component: UserList },
      { path: '/:id', lazy: () => import('./UserPage') },
    ],
  },
]);

const router = createRouter({
  routes,
  notFound: () => <h1>Not found</h1>,
});

function App() {
  provideRouter(router);
  return (
    <>
      <nav>
        <Link to="/" activeClass="" exactActiveClass="active">Home</Link>
        <Link to="/users" preload="hover">Users</Link>
      </nav>
      <main>{routeOutlet()}</main>
    </>
  );
}

function UsersLayout() {
  return (
    <section>
      <h1>Users</h1>
      {routeOutlet()}
    </section>
  );
}

render(() => <App />, document.getElementById('root')!);`,
  'tsx',
);

const navigation = await highlight(
  `import { useRouter } from '@mikata/router';

function SaveButton(props: { id: string }) {
  const router = useRouter();

  async function save() {
    await saveUser(props.id);
    await router.navigate({ path: '/users/:id', params: { id: props.id }, hash: 'saved' });
  }

  return (
    <>
      <button onClick={save}>Save</button>
      <button onClick={() => router.back()}>Cancel</button>
    </>
  );
}`,
  'tsx',
);

const reading = await highlight(
  `import { useMatch, useParams, useRoute } from '@mikata/router';

function UserPage() {
  const params = useParams<'/users/:id'>();
  const inUsers = useMatch('/users'); // true for /users and everything below it
  const route = useRoute(); // the match that rendered this component

  return (
    <p data-section={inUsers() ? 'users' : 'other'} data-route={route()?.route.fullPath}>
      User {params().id}
    </p>
  );
}`,
  'tsx',
);

const search = await highlight(
  `import { defineRoutes, searchParam, useSearchParams } from '@mikata/router';
import type { InferSearchSchema } from '@mikata/router';

const listSearch = {
  q: searchParam.string(),
  page: searchParam.number(1),
  sort: searchParam.enum(['name', 'date'], 'name'),
};

const routes = defineRoutes([
  { path: '/products', component: Products, search: listSearch },
]);

function Products() {
  const [search, setSearch] = useSearchParams<InferSearchSchema<typeof listSearch>>();

  return (
    <>
      <input
        value={search().q}
        onInput={(event) => setSearch({ q: event.currentTarget.value, page: 1 })}
      />
      <button onClick={() => setSearch({ page: search().page + 1 })}>Next page</button>
    </>
  );
}`,
  'tsx',
);

const guards = await highlight(
  `import { createRouter, useGuard } from '@mikata/router';

const router = createRouter({
  routes: [
    { path: '/login', component: LoginPage },
    { path: '/account', component: AccountPage, meta: { requiresAuth: true } },
  ],
  beforeNavigate: async (to, from, signal) => {
    if (!to.meta.requiresAuth) return;
    const response = await fetch('/api/me', { signal });
    if (!response.ok) return { path: '/login', search: { next: to.path } };
  },
  afterNavigate: (to) => trackPageView(to.path),
});

function EditForm() {
  // Removed when the component is disposed.
  useGuard(() => isDirty() ? window.confirm('Discard your changes?') : true);
  return <form>{/* fields */}</form>;
}`,
  'tsx',
);

const loading = await highlight(
  `import { createRouter } from '@mikata/router';

const router = createRouter({
  routes: appRoutes,
  lazyFallback: () => <p>Loading...</p>,
  errorFallback: (error, retry) => (
    <p>
      {error.message} <button onClick={retry}>Try again</button>
    </p>
  ),
  prepare: async ({ route, signal }) => {
    await loadPageData(route.path, signal);
  },
});

await router.whenReady();`,
  'tsx',
);

export default function ClientRouter() {
  useMeta({
    title: 'Client router - Mikata',
    description: 'Nested routes, links, typed search params, guards and lazy pages with @mikata/router.',
  });

  return (
    <article>
      <h1>Client router</h1>
      <p>
        <code>@mikata/router</code> matches URLs to components in the browser.
        Use it directly in a client-only app. Mikata Kit builds the route table
        from files and creates the router for you, but links, hooks, search
        params and guards work the same way in both.
      </p>

      <h2>Define routes</h2>
      <p>
        Child paths are relative to their parent. A parent component renders the
        matched child wherever it calls <code>routeOutlet()</code>. Paths support{' '}
        <code>:params</code> and a trailing <code>*</code>.
      </p>
      <CodeBlock html={setup} />

      <h2>Links</h2>
      <p>
        <code>Link</code> renders an <code>&lt;a&gt;</code> and leaves modified
        clicks, downloads, other targets and external URLs to the browser.
      </p>
      <table>
        <thead><tr><th>Prop</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td><code>to</code></td><td>A path, or an object with <code>path</code>, <code>params</code>, <code>search</code> and <code>hash</code></td></tr>
          <tr><td><code>replace</code></td><td>Replaces the current history entry</td></tr>
          <tr><td><code>activeClass</code></td><td>Added on the target path and every path below it. Defaults to <code>active</code></td></tr>
          <tr><td><code>exactActiveClass</code></td><td>Added only on the target path itself</td></tr>
          <tr><td><code>preload</code></td><td><code>true</code> or <code>"hover"</code> loads a lazy page on hover or focus; <code>"visible"</code> loads it when the link scrolls into view</td></tr>
        </tbody>
      </table>
      <p>
        The exact match also gets <code>aria-current="page"</code>. String
        attributes and <code>onX</code> handlers are passed to the element;
        object styles are not, so write <code>style</code> as a string. Links
        with an unsafe scheme such as <code>javascript:</code> are disabled.
      </p>

      <h2>Navigate from code</h2>
      <CodeBlock html={navigation} />
      <p>
        <code>navigate()</code> accepts the same targets as <code>Link</code>,
        plus <code>replace</code>, <code>state</code> and <code>scroll</code>{' '}
        options, and resolves to <code>{`{ status: 'committed' | 'blocked' | 'aborted' | 'redirected' }`}</code>.
        The router also has <code>back()</code>, <code>forward()</code>,{' '}
        <code>go(delta)</code>, <code>preload(to)</code>, and{' '}
        <code>resolve(to)</code>, which returns the final <code>href</code>{' '}
        without navigating. All <code>&lt;Link&gt;</code> props (<code>to</code>,{' '}
        <code>class</code>, <code>activeClass</code>, and forwarded attributes)
        update reactively when signal-backed.
      </p>

      <h2>Read the current route</h2>
      <p>
        Hooks return signals, so call them where you use the value. The router
        itself exposes <code>path</code>, <code>params</code>,{' '}
        <code>hash</code>, <code>route</code> and <code>location</code>.
      </p>
      <CodeBlock html={reading} />

      <h2>Typed search params</h2>
      <p>
        Put a schema on the route that uses the params. The schema of the
        innermost matched route is the one that applies. Missing or invalid
        values fall back to the default, and defaults are left out of the URL.
        Builders are <code>string</code>, <code>number</code>,{' '}
        <code>boolean</code>, <code>enum</code> and <code>json</code>.
      </p>
      <CodeBlock html={search} />
      <p>
        The setter replaces the current history entry by default (pass{' '}
        <code>{`{ replace: false }`}</code> as a second argument to push a new
        history entry instead) and does not run guards. An object is merged into
        the current params; the result of an updater function replaces them. Only
        keys in the schema are written.
      </p>

      <h2>Guards</h2>
      <p>
        Return nothing or <code>true</code> to allow, <code>false</code> to
        block, or a path or target to redirect. Global guards run first, then
        route guards from parent to child, then guards registered with{' '}
        <code>useGuard()</code>. The third argument aborts when a newer
        navigation starts.
      </p>
      <CodeBlock html={guards} />
      <Callout variant="warning" title="Guards run on initial load and client navigations">
        <p>
          Guards run for the initial URL on startup (opt out with{' '}
          <code>runInitialGuards: false</code>), for programmatic{' '}
          <code>navigate()</code> calls, and for the browser&apos;s back and forward
          buttons (a blocked move is undone). Because client guards still run in
          the browser, enforce authorization on the server as well.{' '}
          <code>afterNavigate</code> is skipped for the first route and for
          search param updates.
        </p>
      </Callout>

      <h2>Loading and errors</h2>
      <p>
        <code>prepare</code> runs after a page's module is imported and before
        the page renders. While a lazy module or <code>prepare</code> is
        pending, <code>router.pending()</code> is true and{' '}
        <code>lazyFallback</code> is shown. A failure goes to{' '}
        <code>errorFallback</code> and <code>router.navigationError()</code>;{' '}
        <code>router.retry()</code> tries again.{' '}
        <code>router.isNavigating()</code> covers a navigation that is still
        waiting on guards.
      </p>
      <CodeBlock html={loading} />

      <h2>History, base path and scrolling</h2>
      <ul>
        <li><code>history</code> is <code>'browser'</code> (default), <code>'hash'</code>, <code>'memory'</code> or your own adapter.</li>
        <li><code>base</code> is the path the app is served under, such as <code>/docs</code>. Routes and links are written without it.</li>
        <li><code>scrollBehavior</code> is <code>'auto'</code>, <code>'smooth'</code>, <code>false</code>, or an object whose <code>selectors</code> name nested scroll containers to restore.</li>
        <li><code>router.dispose()</code> removes the router's listeners.</li>
      </ul>
      <p>
        For tooling, the package also exports the path helpers it uses:{' '}
        <code>joinPaths</code>, <code>fillParams</code>,{' '}
        <code>normalizeBase</code>, <code>stripBase</code>,{' '}
        <code>compilePattern</code> and <code>execPattern</code>, and the history
        factories <code>createBrowserHistory</code>,{' '}
        <code>createHashHistory</code> and <code>createMemoryHistory</code>. Use{' '}
        <code>createTestRouter</code> in tests.
      </p>

      <h2>Where next</h2>
      <ul>
        <li><Link to="/routing/kit">Mikata Kit</Link> adds file routes, loaders and server rendering.</li>
        <li><Link to="/core/boundaries">Boundaries and transitions</Link> covers lazy components and error handling inside a page.</li>
        <li><Link to="/packages/router">@mikata/router</Link> lists every export.</li>
      </ul>
    </article>
  );
}
