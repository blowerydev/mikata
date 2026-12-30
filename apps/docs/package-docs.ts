type ApiRow = {
  name: string;
  kind: string;
  description: string;
};

type RelatedLink = {
  label: string;
  href: string;
};

export type PackageDoc = {
  slug: string;
  title: string;
  description: string;
  install: string;
  imports: string[];
  source: string;
  tests: string[];
  whenToUse: string[];
  apis: ApiRow[];
  example: string;
  exampleLang?: string;
  related: RelatedLink[];
};

export const PACKAGE_DOCS: readonly PackageDoc[] = [
  {
    slug: 'mikata',
    title: 'mikata',
    description:
      'Umbrella package that re-exports the most common app APIs from reactivity, runtime, router, store, form, i18n, and icons.',
    install: 'pnpm add mikata @mikata/runtime @mikata/reactivity\npnpm add -D @mikata/compiler',
    imports: ['signal, computed, render, show, each', 'createRouter, Link, routeOutlet', 'createStore, createQuery, createForm'],
    source: 'packages/mikata',
    tests: ['packages/mikata/__tests__'],
    whenToUse: [
      'App code that wants one simple import surface.',
      'Docs, tutorials, and starter templates where copy-paste clarity matters.',
      'Small apps that are not trying to trim every optional dependency boundary.',
    ],
    apis: [
      { name: 'signal, computed, effect', kind: 'Reactivity', description: 'Core signal primitives from @mikata/reactivity.' },
      { name: 'render, hydrate, show, each', kind: 'Runtime', description: 'DOM rendering and JSX control-flow helpers from @mikata/runtime.' },
      { name: 'createRouter, Link, routeOutlet', kind: 'Routing', description: 'Client routing APIs from @mikata/router.' },
      { name: 'createStore, createQuery', kind: 'State', description: 'Structured state and async query helpers from @mikata/store.' },
      { name: 'createForm, createI18n, createIcon', kind: 'Features', description: 'Common form, i18n, and icon helpers.' },
    ],
    example: `import { signal, computed, render, show } from 'mikata';

function Counter() {
  const [count, setCount] = signal(0);
  const label = computed(() => count() === 1 ? 'click' : 'clicks');

  return (
    <button onClick={() => setCount(count() + 1)}>
      {count()} {label()}
      {show(() => count() >= 5, () => <strong> Nice rhythm.</strong>)}
    </button>
  );
}

render(() => <Counter />, document.getElementById('root')!);`,
    related: [
      { label: 'Choosing packages', href: '/start/choosing-packages' },
      { label: 'Reactivity', href: '/core/reactivity' },
      { label: 'Runtime', href: '/core/runtime' },
    ],
  },
  {
    slug: 'reactivity',
    title: '@mikata/reactivity',
    description:
      'Fine-grained signals, computed values, effects, scopes, batching, and reactive object proxies.',
    install: 'pnpm add @mikata/reactivity',
    imports: ['signal, subscribe, computed, effect, renderEffect', 'reactive, batch, untrack, on', 'createScope, onCleanup, flushSync'],
    source: 'packages/reactivity',
    tests: ['packages/reactivity/__tests__'],
    whenToUse: [
      'Any package or app code that needs state without DOM rendering.',
      'Shared stores, services, and framework internals.',
      'Tests that need deterministic flushing with flushSync().',
    ],
    apis: [
      { name: 'signal(initial, options?)', kind: 'State', description: 'Creates a read signal and setter pair. Supports optional `{ label, equals }` options (or a label string).' },
      { name: 'subscribe(source, fn)', kind: 'State', description: 'Calls fn immediately, then synchronously on every change to a signal or computed getter, even inside batch().' },
      { name: 'computed(fn, options?)', kind: 'Derived', description: 'Caches a derived value, unlinks automatically when unobserved to prevent leaks, and supports `{ label, equals }`.' },
      { name: 'effect(fn), renderEffect(fn)', kind: 'Effects', description: 'Runs side effects when tracked reads change.' },
      { name: 'reactive(object)', kind: 'Objects', description: 'Wraps object properties in fine-grained reactive tracking.' },
      { name: 'batch(fn), untrack(fn), on(source, fn)', kind: 'Control', description: 'Tune dependency tracking and update scheduling; batch() returns the callback result.' },
      { name: 'createScope(fn), createRoot(fn), onCleanup(fn)', kind: 'Lifecycle', description: 'Group effects and teardown work; createRoot() returns the callback result directly.' },
      { name: 'onError(handler), handleError(scope, error)', kind: 'Lifecycle', description: 'Register chained scope error handlers or forward an error to the nearest boundary.' },
      { name: 'getCurrentScope(), runWithOwner(scope, fn)', kind: 'Lifecycle', description: 'Save the active scope and return to it, for example after an await.' },
      { name: 'createLazyScope(fn)', kind: 'Lifecycle', description: 'Like createScope(fn), but returns null when fn registered nothing to clean up.' },
      { name: 'Scope', kind: 'Type', description: 'The scope class: owns effects, cleanup and context, and has dispose().' },
      { name: 'isSignal(value), isReactive(value)', kind: 'Objects', description: 'Test for a signal getter or a reactive object.' },
      { name: 'getGraphSnapshot(), getStats(), getNodesByKind(kind)', kind: 'Debugging', description: 'Read the reactive graph. This and the next row are what DevTools uses, and only return data in development builds.' },
      { name: 'findNodeById, findNodesByLabel, traceDependencies, traceSubscribers', kind: 'Debugging', description: 'Look up nodes in the graph and follow their links.' },
    ],
    example: `import { signal, computed, effect, onCleanup } from '@mikata/reactivity';

const [first, setFirst] = signal('Ada');
const [last, setLast] = signal('Lovelace');
const fullName = computed(() => \`\${first()} \${last()}\`);

effect(() => {
  const title = fullName();
  document.title = title;
  onCleanup(() => {
    document.title = 'Mikata';
  });
});

setFirst('Grace');`,
    related: [
      { label: 'Reactivity guide', href: '/core/reactivity' },
      { label: 'Stores', href: '/state/stores' },
    ],
  },
  {
    slug: 'runtime',
    title: '@mikata/runtime',
    description:
      'JSX runtime, DOM renderer, component lifecycle, control flow, context, portals, suspense, lazy loading, and hydration helpers.',
    install: 'pnpm add @mikata/runtime',
    imports: ['render, hydrate, onMount, onCleanup', 'show, each, switchMatch, Dynamic, RawHTML', 'createContext, provide, inject, portal'],
    source: 'packages/runtime',
    tests: ['packages/runtime/__tests__'],
    whenToUse: [
      'Apps or packages that render Mikata JSX.',
      'Custom component libraries that need lifecycle and context primitives.',
      'SSR clients that hydrate server-rendered DOM.',
    ],
    apis: [
      { name: 'render(fn, container)', kind: 'Rendering', description: 'Mounts a component tree into a container and returns a disposer.' },
      { name: 'hydrate(fn, container, options?)', kind: 'Hydration', description: 'Adopts existing SSR DOM instead of recreating it.' },
      { name: 'onMount(fn), onCleanup(fn), onError(fn)', kind: 'Lifecycle', description: 'Run browser work after insertion (inside the owning scope, supporting returned cleanups), teardown on disposal, and handle descendant errors.' },
      { name: 'show, each, switchMatch, Dynamic', kind: 'Control flow', description: 'Render conditional, list, branch, and dynamic component regions. show() and each() accept options as the 3rd argument when no fallback is needed.' },
      { name: 'createContext, provide, inject', kind: 'Context', description: 'Pass dependencies through the component tree; supports explicit undefined defaults and inject(ctx, fallback).' },
      { name: 'Suspense, lazy, ErrorBoundary', kind: 'Boundaries', description: 'Handle async queries/components (Suspense accepts plain JSX children or function children) and rendering failures.' },
      { name: 'portal, transition, transitionGroup', kind: 'Placement', description: 'Render into another element, and animate content as it enters and leaves with unified options and reactive list indices.' },
      { name: 'mergeProps, splitProps, reactiveProps, createDerivedSignal', kind: 'Props', description: 'Add defaults, forward props and build them in code without losing reactivity.' },
      { name: 'useEventListener, useInterval, useTimeout, useSubscription', kind: 'Lifecycle', description: 'SSR-safe listeners, timers and subscriptions that end with their component.' },
      { name: 'useResizeObserver, useMutationObserver, useIntersectionObserver', kind: 'Lifecycle', description: 'SSR-safe browser observers accepting Elements, Refs, or reactive getters that disconnect with their component.' },
      { name: 'installDevTools, installErrorOverlay, reportOverlayError', kind: 'Development', description: 'Set up the DevTools panel and error overlay when not using render() or hydrate().' },
    ],
    example: `import { render, show, each, onMount } from '@mikata/runtime';
import { signal } from '@mikata/reactivity';

function TodoList() {
  const [items, setItems] = signal(['Write docs', 'Ship release']);

  onMount(() => {
    console.log('TodoList mounted');
  });

  return (
    <section>
      {show(() => items().length === 0, () => <p>No tasks yet.</p>)}
      <ul>{each(items, (item) => <li>{item}</li>)}</ul>
      <button onClick={() => setItems([...items(), 'Celebrate'])}>Add</button>
    </section>
  );
}

render(() => <TodoList />, document.getElementById('root')!);`,
    related: [
      { label: 'Runtime guide', href: '/core/runtime' },
      { label: 'Control flow', href: '/core/control-flow' },
      { label: 'Boundaries and transitions', href: '/core/boundaries' },
      { label: 'Props and lifecycle helpers', href: '/core/props-lifecycle' },
      { label: 'Rendering and hydration', href: '/core/rendering' },
    ],
  },
  {
    slug: 'compiler',
    title: '@mikata/compiler',
    description:
      'Vite plugin and Babel transform that compile JSX into direct DOM operations using @mikata/runtime helpers.',
    install: 'pnpm add -D @mikata/compiler',
    imports: ['mikata default Vite plugin', 'mikataJSXPlugin advanced Babel transform', 'MikataPluginOptions type'],
    source: 'packages/compiler',
    tests: ['packages/compiler/__tests__'],
    whenToUse: [
      'Vite apps that write Mikata JSX.',
      'Tooling that needs the lower-level Babel JSX transform.',
      'Debugging generated DOM helper output or HMR behavior.',
    ],
    apis: [
      { name: 'mikata(options?)', kind: 'Vite plugin', description: 'Configures JSX preservation, __DEV__, transform, source maps, and HMR.' },
      { name: 'MikataPluginOptions.dev', kind: 'Option', description: 'Enables development diagnostics; on unless Vite runs in production mode.' },
      { name: 'MikataPluginOptions.hmr', kind: 'Option', description: 'Enables component hot replacement during Vite serve.' },
      { name: 'MikataPluginOptions.generate', kind: 'Option', description: 'Output target: "dom" (default) emits DOM templates; "ssr" emits escaped HTML string emitters.' },
      { name: 'MikataPluginOptions.runtimeImportSource', kind: 'Option', description: 'Customizes the module specifier used for compiled runtime helpers.' },
      { name: 'MikataPluginOptions.serverImportSource', kind: 'Option', description: 'Customizes the module specifier used for compiled SSR helpers when generate is "ssr".' },
      { name: 'mikataJSXPlugin', kind: 'Babel plugin', description: 'Low-level transform used by the Vite plugin.' },
    ],
    example: `import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';

export default defineConfig({
  plugins: [
    mikata({
      dev: process.env.NODE_ENV !== 'production',
      hmr: true,
    }),
  ],
});`,
    exampleLang: 'ts',
    related: [
      { label: 'Compiler guide', href: '/core/compiler' },
      { label: 'Installation', href: '/start/install' },
      { label: 'Tooling compiler docs', href: '/tooling/compiler' },
    ],
  },
  {
    slug: 'router',
    title: '@mikata/router',
    description:
      'Client-side routing with nested layouts, route guards, typed params, typed search params, history adapters, and link components.',
    install: 'pnpm add @mikata/router',
    imports: ['createRouter, defineRoutes, searchParam', 'provideRouter, routeOutlet, Link', 'useRouter, useParams, useSearchParams, useGuard'],
    source: 'packages/router',
    tests: ['packages/router/__tests__'],
    whenToUse: [
      'SPAs that need URL state without the full Kit file-router.',
      'Tests and examples that need memory routing.',
      'Apps with nested layouts or typed query strings.',
    ],
    apis: [
      { name: 'createRouter(options)', kind: 'Router', description: 'Creates the router with routes, history mode, base path, guards, and scroll behavior. Guards run on initial load (unless runInitialGuards: false), navigation, and back/forward. navigate() resolves to a NavigationResult status.' },
      { name: 'defineRoutes(routes)', kind: 'Routes', description: 'Preserves route definitions and path types.' },
      { name: 'searchParam', kind: 'Search', description: 'Defines typed string, number, boolean, enum, and JSON search params.' },
      { name: 'provideRouter, routeOutlet', kind: 'Rendering', description: 'Provide router context and render matched route components.' },
      { name: 'Link', kind: 'Navigation', description: 'Anchor component with base-aware href, active state, click interception, and lazy-route preload on hover or visibility.' },
      { name: 'useParams, useSearchParams, useMatch', kind: 'Hooks', description: 'Read current route state from components.' },
      { name: 'useRouter, useRoute, useGuard', kind: 'Hooks', description: 'Get the router, the match that rendered this component, and block or redirect navigation.' },
      { name: 'createBrowserHistory, createHashHistory, createMemoryHistory', kind: 'History', description: 'Ready-made history adapters; pass your own to createRouter to replace them.' },
      { name: 'createTestRouter(options)', kind: 'Testing', description: 'A router on in-memory history, started at a path you choose.' },
      { name: 'joinPaths, fillParams, normalizeBase, stripBase, compilePattern, execPattern', kind: 'Paths', description: 'The path helpers the router uses, for tools built on it.' },
    ],
    example: `import { createRouter, provideRouter, routeOutlet, Link } from '@mikata/router';
import { render } from '@mikata/runtime';

const router = createRouter({
  routes: [
    { path: '/', component: Home },
    { path: '/users/:id', component: User },
  ],
});

function App() {
  provideRouter(router);
  return (
    <>
      <nav><Link to="/users/42">Ada</Link></nav>
      {routeOutlet()}
    </>
  );
}

render(() => <App />, document.getElementById('root')!);`,
    related: [
      { label: 'Client router', href: '/routing/router' },
      { label: 'Kit routing', href: '/routing/kit' },
      { label: 'Layouts', href: '/app/layouts' },
    ],
  },
  {
    slug: 'kit',
    title: '@mikata/kit',
    description:
      'Meta-framework layer for file routes, route manifests, SSR, SSG, loaders, actions, API routes, metadata, and deploy adapters.',
    install: 'pnpm add @mikata/kit',
    imports: ['mikataKit Vite plugin', '@mikata/kit/client mount', '@mikata/kit/server renderRoute', '@mikata/kit/head useMeta'],
    source: 'packages/kit',
    tests: ['packages/kit/__tests__', 'examples/kit-ssr'],
    whenToUse: [
      'Apps that want file-based routing and prerendering.',
      'SSR apps with loaders, actions, sessions, and API routes.',
      'Static sites that still want a hydrated client.',
    ],
    apis: [
      { name: 'mikataKit(options)', kind: 'Vite plugin', description: 'Scans routes, emits manifests, injects setup HTML, and runs prerender.' },
      { name: 'mount(manifest, root, options?)', kind: 'Client', description: 'Preloads the initial match and hydrates the app.' },
      { name: 'renderRoute(manifest, { url, request?, cookieHeader?, locals? })', kind: 'Server', description: 'Runs the action and loaders for a URL (with collision-free layout/index keys and Edge-compatible crypto) and renders it to HTML.' },
      { name: 'load, useLoaderData', kind: 'Data', description: 'Server/client data loading with typed route data and per-request locals.' },
      { name: 'action, Form, useActionData, useSubmission, useFormStatus', kind: 'Mutations', description: 'Progressively enhanced form submissions with reactive pending status.' },
      { name: 'useMeta', kind: 'Head', description: 'Declare titles, descriptions, meta/link/script tags, htmlAttrs, and bodyAttrs from route components.' },
      { name: 'handle (KitMiddleware)', kind: 'Middleware', description: 'Optional server-entry middleware hook wrapping API dispatch and SSR rendering with per-request locals.' },
      { name: 'createBrowserCookies()', kind: 'Cookies', description: 'The cookies object that loaders receive, backed by document.cookie.' },
      { name: 'ensureCsrfToken(cookies, options?), provideCsrfToken(token)', kind: 'Custom hosts', description: 'Create the CSRF cookie and make its token available to Form. renderRoute() and mount() do both.' },
      { name: 'dispatchApiRoute(url, method, apiRoutes, request)', kind: 'Custom hosts', description: 'Runs a matching API route, or returns null when there is none.' },
      { name: 'provideLoaderData, provideActionData, provideFormContext, provideMetaRegistry', kind: 'Custom hosts', description: 'Supply the data that Kit hooks and Form read, when rendering without mount() or renderRoute().' },
    ],
    example: `import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';
import { mikataKit } from '@mikata/kit';

export default defineConfig({
  plugins: [
    mikata(),
    mikataKit({
      routesDir: 'src/routes',
      prerender: true,
      css: '/src/styles.css',
    }),
  ],
});`,
    exampleLang: 'ts',
    related: [
      { label: 'File routes', href: '/app/file-routes' },
      { label: 'SSR and SSG', href: '/app/ssr-ssg' },
      { label: 'Deployment', href: '/app/deployment' },
    ],
  },
  {
    slug: 'server',
    title: '@mikata/server',
    description:
      'Server-side renderer that runs Mikata components against a DOM shim, plus an explicit static-string path for trusted escaped HTML emitters.',
    install: 'pnpm add @mikata/server',
    imports: ['renderToString, renderToStream, renderToStaticString, installShim', 'escapeText, escapeAttr', 'escapeStateScript, renderStateScript', 'isSSR'],
    source: 'packages/server',
    tests: ['packages/server/__tests__'],
    whenToUse: [
      'Custom SSR integrations outside @mikata/kit.',
      'Tests or tools that need a server DOM shim.',
      'Compiled or custom static emitters that return trusted escaped HTML strings directly.',
      'Streaming SSR with Suspense fallbacks and out-of-order query resolution.',
    ],
    apis: [
      { name: 'renderToString(component, options?)', kind: 'SSR', description: 'Renders a component tree to HTML plus optional query state script using AsyncLocalStorage isolation when available.' },
      { name: 'renderToStream(component, options?)', kind: 'Streaming SSR', description: 'Streams the static shell and initial Suspense fallbacks immediately, then flushes each Suspense boundary out-of-order as its queries settle plus the hydration state script.' },
      { name: 'renderToStaticString(component)', kind: 'SSR', description: 'Fast path for @mikata/compiler generate: "ssr" or custom string-only SSR emitters that bypass the DOM shim and query collection.' },
      { name: 'verifyHydration', kind: 'Option', description: 'Hydrates the generated HTML in the shim to catch SSR/client mismatches.' },
      { name: 'installShim()', kind: 'DOM shim', description: 'Installs the minimal DOM implementation used by the renderer.' },
      { name: 'escapeText(value)', kind: 'Serialization', description: 'Escapes text content for custom string emitters.' },
      { name: 'escapeAttr(value)', kind: 'Serialization', description: 'Escapes attribute values for custom string emitters.' },
      { name: 'renderStateScript(state, global)', kind: 'Serialization', description: 'Builds an inline state payload script.' },
      { name: 'isSSR', kind: 'Runtime flag', description: 'Reports whether runtime code is executing during server rendering.' },
      { name: 'runWithRenderLock(fn)', kind: 'SSR', description: 'Runs fn when no other render is in progress. Do not call renderToString() inside it, because that waits forever.' },
    ],
    example: `import { renderToString } from '@mikata/server';
import { App } from './App';

export async function renderPage(url: string) {
  const { html, stateScript } = await renderToString(() => <App url={url} />, {
    verifyHydration: true,
  });

  return \`<!doctype html>
<html>
  <body>
    <div id="root">\${html}</div>
    \${stateScript}
    <script type="module" src="/src/entry-client.tsx"></script>
  </body>
</html>\`;
}`,
    related: [
      { label: 'Rendering and hydration', href: '/core/rendering' },
      { label: 'SSR and SSG', href: '/app/ssr-ssg' },
    ],
  },
  {
    slug: 'store',
    title: '@mikata/store',
    description:
      'Structured reactive stores, keyed selectors, shared-cache async queries, mutations, invalidation, and SSR query collection.',
    install: 'pnpm add @mikata/store',
    imports: ['createStore, createSelector', 'createQuery, createMutation', 'createQueryClient, provideQueryClient, useQueryClient', 'invalidateTags, collectAll'],
    source: 'packages/store',
    tests: ['packages/store/__tests__'],
    whenToUse: [
      'Object-shaped client state that would be awkward as many signals.',
      'Async data with shared client caching, in-flight deduplication, optimistic updates, retry, and invalidation.',
      'SSR routes that need to collect query payloads before hydration.',
    ],
    apis: [
      { name: 'createStore(initial)', kind: 'Store', description: 'Creates a reactive object and batched setter with deep read-only protection in dev mode.' },
      { name: 'createSelector(source)', kind: 'Selectors', description: 'Efficient keyed boolean checks for selected rows/items.' },
      { name: 'createQuery(options)', kind: 'Async', description: 'Fetch state with shared client caching, in-flight dedup, tags, retry, staleTime, keepPreviousData, and hydration.' },
      { name: 'createQueryClient, provideQueryClient, useQueryClient', kind: 'Cache', description: 'Create/provide a shared QueryClient with getQueryData, setQueryData, prefetchQuery, and invalidateQueries.' },
      { name: 'createMutation(options)', kind: 'Mutations', description: 'Async write state with mutate, throwing mutateAsync, isError/isSuccess, and tag invalidation.' },
      { name: 'invalidateTags(tags)', kind: 'Cache', description: 'Marks queries matching a tag or list of tags stale and refetches them.' },
    ],
    example: `import { createStore, createQuery, invalidateTags } from '@mikata/store';

const [filters, setFilters] = createStore({ search: '' });

const users = createQuery({
  key: () => ['users', filters.search],
  tags: ['users'],
  fn: async () => {
    const res = await fetch('/api/users?q=' + encodeURIComponent(filters.search));
    return res.json() as Promise<Array<{ id: string; name: string }>>;
  },
});

setFilters({ search: 'ada' });
invalidateTags('users');`,
    exampleLang: 'ts',
    related: [
      { label: 'Stores', href: '/state/stores' },
      { label: 'Queries and mutations', href: '/state/queries' },
    ],
  },
  {
    slug: 'persist',
    title: '@mikata/persist',
    description:
      'Storage-backed signals with localStorage, sessionStorage, IndexedDB, serialization, migration, and cross-tab sync support.',
    install: 'pnpm add @mikata/persist',
    imports: ['persistedSignal', 'localStorageAdapter, sessionStorageAdapter', 'indexedDBStorage'],
    source: 'packages/persist',
    tests: ['packages/persist/__tests__'],
    whenToUse: [
      'User preferences that should survive reloads.',
      'Draft form state and small offline-friendly values.',
      'Versioned client storage with custom serializers.',
    ],
    apis: [
      { name: 'persistedSignal(key, initial, options?)', kind: 'State', description: 'Creates a [get, set, controls] signal synchronized to a storage adapter with optional debounce and onError.' },
      { name: 'localStorageAdapter', kind: 'Storage', description: 'Default browser localStorage adapter.' },
      { name: 'sessionStorageAdapter', kind: 'Storage', description: 'Per-tab storage adapter.' },
      { name: 'indexedDBStorage({ dbName?, storeName? })', kind: 'Storage', description: 'Creates an async IndexedDB-backed storage adapter.' },
      { name: 'migrate, serialize, deserialize', kind: 'Options', description: 'Customize versioning and non-JSON values.' },
    ],
    example: `import { persistedSignal } from '@mikata/persist';

const [theme, setTheme] = persistedSignal('theme', 'system', {
  version: 1,
  sync: true,
});

setTheme('dark');
console.log(theme());`,
    exampleLang: 'ts',
    related: [
      { label: 'Persistence guide', href: '/state/persistence' },
      { label: 'Theming', href: '/ui/theming' },
    ],
  },
  {
    slug: 'form',
    title: '@mikata/form',
    description:
      'Form state, field props, validation resolvers, nested path helpers, and field-array utilities.',
    install: 'pnpm add @mikata/form',
    imports: ['createForm, createFieldArray', 'getPath, setPath', 'FormOptions, MikataForm, ValidatorSpec'],
    source: 'packages/form',
    tests: ['packages/form/__tests__'],
    whenToUse: [
      'Forms that need touched/dirty/error state.',
      'Validation with custom functions or schema-library resolvers.',
      'Repeatable field groups such as addresses, contacts, and line items.',
    ],
    apis: [
      { name: 'createForm(options)', kind: 'Form', description: 'Creates fine-grained field values, typed dot-paths, errors, isSubmitting, input props, async validation, submit, and reset helpers.' },
      { name: 'form.getInputProps(path, options?)', kind: 'Fields', description: 'Connects DOM/UI inputs to fine-grained form state.' },
      { name: 'form.onSubmit(onValid, onInvalid?), form.validateAsync()', kind: 'Submit', description: 'Validates (including async validators), tracks isSubmitting, and dispatches submit callbacks.' },
      { name: 'createFieldArray(form, path)', kind: 'Arrays', description: 'Manages repeatable nested fields.' },
      { name: 'zodResolver, valibotResolver, yupResolver, joiResolver, superstructResolver', kind: 'Resolvers', description: 'Validate with a schema library. Each is imported from @mikata/form/resolvers/<library>.' },
      { name: 'getPath, setPath', kind: 'Utilities', description: 'Read and write nested values by dotted path.' },
    ],
    example: `import { createForm } from '@mikata/form';

const form = createForm({
  initialValues: { email: '', password: '' },
  validate: {
    email: (value) => String(value).includes('@') ? null : 'Enter an email',
    password: (value) => String(value).length >= 8 ? null : 'Use at least 8 characters',
  },
});

export function LoginForm() {
  return (
    <form onSubmit={form.onSubmit((values) => console.log(values))}>
      <input {...form.getInputProps('email')} />
      <input type="password" {...form.getInputProps('password')} />
      <button type="submit">Sign in</button>
    </form>
  );
}`,
    related: [
      { label: 'Forms guide', href: '/state/forms' },
      { label: 'Model binding', href: '/core/model-binding' },
      { label: 'Inputs', href: '/ui/inputs' },
    ],
  },
  {
    slug: 'i18n',
    title: '@mikata/i18n',
    description:
      'Locale switching, reactive translations, interpolation, plural rules, ICU message formatting, and formatter hooks.',
    install: 'pnpm add @mikata/i18n',
    imports: ['createI18n, provideI18n, useI18n', 'formatIcu, parseIcu, looksLikeIcu', 'formatMessage, interpolate'],
    source: 'packages/i18n',
    tests: ['packages/i18n/__tests__'],
    whenToUse: [
      'Apps with multiple locales or runtime locale switching.',
      'Messages with variables, plurals, or simple ICU syntax.',
      'Component trees that need a shared translation context.',
    ],
    apis: [
      { name: 'createI18n(options)', kind: 'Instance', description: 'Creates locale state, translator, dictionary loading, and formatters.' },
      { name: 'provideI18n, useI18n', kind: 'Context', description: 'Share and consume an i18n instance from components.' },
      { name: 't(key, params?)', kind: 'Translate', description: 'Reactive translation function returned by the instance.' },
      { name: 'formatMessage, interpolate', kind: 'Messages', description: 'Format templates and replace named values.' },
      { name: 'formatIcu, parseIcu', kind: 'ICU', description: 'Format and inspect ICU-like messages.' },
    ],
    example: `import { createI18n, provideI18n, useI18n } from '@mikata/i18n';

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages: {
    en: { hello: 'Hello, {{name}}!' },
    fr: { hello: 'Bonjour, {{name}}!' },
  },
});

export function App() {
  provideI18n(i18n);
  const { t, setLocale } = useI18n();

  return <button onClick={() => setLocale('fr')}>{t('hello', { name: 'Ada' })}</button>;
}`,
    related: [
      { label: 'i18n guide', href: '/state/i18n' },
      { label: 'UI labels and direction', href: '/ui/theming' },
    ],
  },
  {
    slug: 'ui',
    title: '@mikata/ui',
    description:
      'Themeable component library with layout, typography, inputs, buttons, feedback, data display, navigation, overlays, and utility hooks.',
    install: 'pnpm add @mikata/ui',
    imports: ['ThemeProvider, createTheme, applyThemeToDocument', 'Button, TextInput, Modal, Table, Tabs', 'createDisclosure, createClipboard, onHotkeys'],
    source: 'packages/ui',
    tests: ['packages/ui/__tests__'],
    whenToUse: [
      'Apps that need accessible components with one theme system.',
      'Admin tools, dashboards, and forms that need consistent controls.',
      'Teams that want utility hooks alongside components.',
    ],
    apis: [
      { name: 'ThemeProvider, createTheme', kind: 'Theme', description: 'Provide tokens, color scheme, direction, and component defaults.' },
      { name: 'defaultTheme, darkTheme, BUILT_IN_COLORS', kind: 'Theme', description: 'The base tokens, their dark values, and the built-in palette names.' },
      { name: 'toast', kind: 'Feedback', description: 'Show, update and dismiss notifications from code.' },
      { name: 'Layout components', kind: 'Layout', description: 'Box, Stack, Group, Grid, Flex, Container, AppShell, ScrollArea, and more.' },
      { name: 'Input components', kind: 'Inputs', description: 'Text, select, checkbox, slider, date, file, chip, and rating controls. See Component props for all of them.' },
      { name: 'Overlay components', kind: 'Overlays', description: 'Modal, Drawer, Popover, Tooltip, HoverCard, Overlay, and Affix.' },
      { name: 'create* and on* helpers', kind: 'Utilities', description: 'Disclosure, clipboard, media query, storage, hotkeys, focus trap, and observers.' },
    ],
    example: `import { ThemeProvider, Button, TextInput, Stack } from '@mikata/ui';
import '@mikata/ui/styles.css';

export function Signup() {
  return (
    <ThemeProvider>
      <Stack gap="md">
        <TextInput label="Email" type="email" />
        <Button variant="filled">Create account</Button>
      </Stack>
    </ThemeProvider>
  );
}`,
    related: [
      { label: 'UI overview', href: '/ui/overview' },
      { label: 'Component props', href: '/ui/components' },
      { label: 'UI utilities', href: '/ui/utilities' },
      { label: 'Theming', href: '/ui/theming' },
      { label: 'Actions', href: '/ui/actions' },
    ],
  },
  {
    slug: 'icons',
    title: '@mikata/icons',
    description:
      'SVG icon primitives, built-in icons, and a createIcon helper compatible with Lucide-style icon node tuples.',
    install: 'pnpm add @mikata/icons',
    imports: ['createIcon', 'Copy, Check, Github, Sun, Moon', 'IconNode, IconProps'],
    source: 'packages/icons',
    tests: ['packages/icons/__tests__'],
    whenToUse: [
      'Buttons, menus, navigation, and status UI that need consistent SVG icons.',
      'Custom icon sets represented as icon-node tuples.',
      'Apps that use @mikata/ui icon props.',
    ],
    apis: [
      { name: 'createIcon(node, props?)', kind: 'Render', description: 'Creates an SVG element from an icon tuple.' },
      { name: 'ChevronUp, ChevronDown, ChevronLeft, ChevronRight, ExternalLink', kind: 'Icons', description: 'Direction and link icons.' },
      { name: 'Info, Warning, CheckCircle, ErrorCircle', kind: 'Icons', description: 'Status icons.' },
      { name: 'Check, Close, Copy, Edit, Minus, Plus, Refresh, Search, Trash', kind: 'Icons', description: 'Action icons.' },
      { name: 'DotsVertical, Eye, EyeOff, Github, Home, Menu, Monitor, Moon, Settings, Star, Sun, User', kind: 'Icons', description: 'Menu, visibility, theme and other icons.' },
      { name: 'IconNode', kind: 'Type', description: 'Tuple representation of an SVG root and children.' },
      { name: 'IconProps', kind: 'Type', description: 'Size, stroke width, class, aria, and SVG attributes.' },
    ],
    example: `import { createIcon, Github } from '@mikata/icons';

export function GitHubLink() {
  return (
    <a href="https://github.com/blowerydev/mikata" aria-label="Mikata on GitHub">
      {createIcon(Github, { size: 18 })}
    </a>
  );
}`,
    related: [
      { label: 'UI actions', href: '/ui/actions' },
      { label: 'UI overview', href: '/ui/overview' },
    ],
  },
  {
    slug: 'testing',
    title: '@mikata/testing',
    description:
      'Vitest-oriented render helpers, DOM queries, event helpers, and flush utilities for Mikata components.',
    install: 'pnpm add -D @mikata/testing vitest jsdom',
    imports: ['renderComponent, renderContent, cleanup', 'fireEvent, waitFor, waitForUpdate, flush', 'flushSync'],
    source: 'packages/testing',
    tests: ['packages/testing/__tests__'],
    whenToUse: [
      'Component tests that need a DOM container, accessible queries, and automatic cleanup.',
      'Event tests that should mirror browser input and focus behavior.',
      'Reactive and async assertions that need deterministic flushing.',
    ],
    apis: [
      { name: 'renderComponent(Component, props?)', kind: 'Render', description: 'Mounts a component into document.body and returns DOM + accessible query helpers (getByRole, getByLabelText, getByTestId).' },
      { name: 'renderContent(fn)', kind: 'Render', description: 'Mounts arbitrary DOM-producing content.' },
      { name: 'cleanup()', kind: 'Lifecycle', description: 'Disposes all mounted test trees (ideal for afterEach(cleanup)).' },
      { name: 'fireEvent', kind: 'Events', description: 'Dispatches click, input, change, key, focus, blur, and submit events.' },
      { name: 'waitFor(assertion, options?), waitForUpdate()', kind: 'Async', description: 'Polls an assertion across reactive flushes, or flushes and awaits one microtask.' },
      { name: 'flush()', kind: 'Sync', description: 'Flushes pending reactive work immediately.' },
    ],
    example: `import { describe, expect, it } from 'vitest';
import { renderComponent, fireEvent, waitForUpdate } from '@mikata/testing';
import { Counter } from './Counter';

it('increments on click', async () => {
  const view = renderComponent(Counter, { initial: 0 });

  fireEvent.click(view.get('button'));
  await waitForUpdate();

  expect(view.text()).toContain('1');
  view.dispose();
});`,
    related: [
      { label: 'Testing docs', href: '/tooling/testing' },
      { label: 'Runtime rendering', href: '/core/rendering' },
    ],
  },
  {
    slug: 'eslint-plugin',
    title: '@mikata/eslint-plugin',
    description:
      'ESLint rules and recommended configs that catch common Mikata component, signal, effect, and Kit route mistakes.',
    install: 'pnpm add -D @mikata/eslint-plugin eslint typescript-eslint',
    imports: ['default plugin export', 'rules named export', 'configs.recommended, configs.recommended-kit'],
    source: 'packages/eslint-plugin',
    tests: ['packages/eslint-plugin/__tests__'],
    whenToUse: [
      'Apps that want guardrails for setup-runs-once components.',
      'Teams adopting Mikata signal and cleanup conventions.',
      'Kit apps that want route-specific lint rules.',
    ],
    apis: [
      { name: 'configs.recommended', kind: 'Config', description: 'Flat config with core Mikata rules under the @mikata/ prefix.' },
      { name: 'configs.recommended-kit', kind: 'Config', description: 'The recommended rules plus Kit route rules for redirects and API route exports.' },
      { name: 'configs.legacy-recommended, configs.legacy-recommended-kit', kind: 'Config', description: 'The same rule sets in .eslintrc format.' },
      { name: 'rules', kind: 'Rules', description: 'Named rule modules for custom ESLint config composition.' },
      { name: 'rules-of-setup', kind: 'Rule', description: 'Ensures setup-only APIs run in valid component/scope positions.' },
      { name: 'require-effect-cleanup', kind: 'Rule', description: 'Flags effects/listeners/timers without cleanup.' },
      { name: 'prefer-selector-in-each', kind: 'Rule', description: 'Warns when repeated rows compare a shared signal to each item key instead of using createSelector().' },
    ],
    example: `import tseslint from 'typescript-eslint';
import mikata from '@mikata/eslint-plugin';

export default [
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    ...mikata.configs.recommended,
  },
];`,
    exampleLang: 'js',
    related: [
      { label: 'ESLint docs', href: '/tooling/eslint' },
      { label: 'Runtime lifecycle', href: '/core/runtime' },
    ],
  },
  {
    slug: 'create-mikata',
    title: 'create-mikata',
    description:
      'Project scaffolder for Mikata apps with presets, package-manager detection, feature flags, and generated examples.',
    install: 'pnpm create mikata my-app',
    imports: ['CLI command: create-mikata', '--template minimal|spa|ssr|full', '--router, --kit, --ui, --testing, --eslint'],
    source: 'packages/create-mikata',
    tests: ['packages/create-mikata/__tests__', 'packages/create-mikata/templates'],
    whenToUse: [
      'Starting a new Mikata app from a maintained template.',
      'Creating a router, Kit SSR, UI, testing, or full-stack starter.',
      'Checking how recommended app files are wired together.',
    ],
    apis: [
      { name: '--template <preset>', kind: 'Preset', description: 'Selects minimal, spa, ssr, or full feature sets.' },
      { name: '--router / --kit', kind: 'Routing', description: 'Adds SPA router or Kit file routing and SSR setup.' },
      { name: '--ui / --icons', kind: 'Interface', description: 'Adds component styles, ThemeProvider, and icon examples.' },
      { name: '--form / --i18n / --store', kind: 'Features', description: 'Adds example code that uses the APIs re-exported by mikata.' },
      { name: '--testing / --eslint', kind: 'Tooling', description: 'Adds Vitest helpers and Mikata lint rules.' },
      { name: '--yes, --pm', kind: 'Automation', description: 'Skips prompts and chooses the install command hint.' },
    ],
    example: `pnpm create mikata my-app --template full --pm pnpm
cd my-app
pnpm install
pnpm dev`,
    exampleLang: 'shell',
    related: [
      { label: 'Installation', href: '/start/install' },
      { label: 'Project structure', href: '/start/project-structure' },
      { label: 'create-mikata tooling', href: '/tooling/create-mikata' },
    ],
  },
];
