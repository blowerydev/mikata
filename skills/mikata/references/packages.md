# Mikata — Package API References

> Install commands, exports, core API tables, and examples for all 16 Mikata packages.

## mikata

Umbrella package that re-exports the most common app APIs from reactivity, runtime, router, store, form, i18n, and icons.

### Install

```bash
pnpm add mikata @mikata/runtime @mikata/reactivity
pnpm add -D @mikata/compiler
```

### When to use

- App code that wants one simple import surface.
- Docs, tutorials, and starter templates where copy-paste clarity matters.
- Small apps that are not trying to trim every optional dependency boundary.

### Exports

- `signal, computed, render, show, each`
- `createRouter, Link, routeOutlet`
- `createStore, createQuery, createForm`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `signal, computed, effect` | Reactivity | Core signal primitives from @mikata/reactivity. |
| `render, hydrate, show, each` | Runtime | DOM rendering and JSX control-flow helpers from @mikata/runtime. |
| `createRouter, Link, routeOutlet` | Routing | Client routing APIs from @mikata/router. |
| `createStore, createQuery` | State | Structured state and async query helpers from @mikata/store. |
| `createForm, createI18n, createIcon` | Features | Common form, i18n, and icon helpers. |

### Example

```tsx
import { signal, computed, render, show } from 'mikata';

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

render(() => <Counter />, document.getElementById('root')!);
```

### Documentation

- [Choosing packages](https://blowerydev.github.io/mikata/start/choosing-packages.md)
- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md)
- [Runtime](https://blowerydev.github.io/mikata/core/runtime.md)

---

## @mikata/reactivity

Fine-grained signals, computed values, effects, scopes, batching, and reactive object proxies.

### Install

```bash
pnpm add @mikata/reactivity
```

### When to use

- Any package or app code that needs state without DOM rendering.
- Shared stores, services, and framework internals.
- Tests that need deterministic flushing with flushSync().

### Exports

- `signal, subscribe, computed, effect, renderEffect`
- `reactive, batch, untrack, on`
- `createScope, onCleanup, flushSync`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `signal(initial, options?)` | State | Creates a read signal and setter pair. Supports optional `{ label, equals }` options (or a label string). |
| `subscribe(source, fn)` | State | Calls fn immediately, then synchronously on every change to a signal or computed getter, even inside batch(). |
| `computed(fn, options?)` | Derived | Caches a derived value, unlinks automatically when unobserved to prevent leaks, and supports `{ label, equals }`. |
| `effect(fn), renderEffect(fn)` | Effects | Runs side effects when tracked reads change. |
| `reactive(object)` | Objects | Wraps object properties in fine-grained reactive tracking. |
| `batch(fn), untrack(fn), on(source, fn)` | Control | Tune dependency tracking and update scheduling; batch() returns the callback result. |
| `createScope(fn), createRoot(fn), onCleanup(fn)` | Lifecycle | Group effects and teardown work; createRoot() returns the callback result directly. |
| `onError(handler), handleError(scope, error)` | Lifecycle | Register chained scope error handlers or forward an error to the nearest boundary. |
| `getCurrentScope(), runWithOwner(scope, fn)` | Lifecycle | Save the active scope and return to it, for example after an await. |
| `createLazyScope(fn)` | Lifecycle | Like createScope(fn), but returns null when fn registered nothing to clean up. |
| `Scope` | Type | The scope class: owns effects, cleanup and context, and has dispose(). |
| `isSignal(value), isReactive(value)` | Objects | Test for a signal getter or a reactive object. |
| `getGraphSnapshot(), getStats(), getNodesByKind(kind)` | Debugging | Read the reactive graph. This and the next row are what DevTools uses, and only return data in development builds. |
| `findNodeById, findNodesByLabel, traceDependencies, traceSubscribers` | Debugging | Look up nodes in the graph and follow their links. |

### Example

```tsx
import { signal, computed, effect, onCleanup } from '@mikata/reactivity';

const [first, setFirst] = signal('Ada');
const [last, setLast] = signal('Lovelace');
const fullName = computed(() => `${first()} ${last()}`);

effect(() => {
  const title = fullName();
  document.title = title;
  onCleanup(() => {
    document.title = 'Mikata';
  });
});

setFirst('Grace');
```

### Documentation

- [Reactivity guide](https://blowerydev.github.io/mikata/core/reactivity.md)
- [Stores](https://blowerydev.github.io/mikata/state/stores.md)

---

## @mikata/runtime

JSX runtime, DOM renderer, component lifecycle, control flow, context, portals, suspense, lazy loading, and hydration helpers.

### Install

```bash
pnpm add @mikata/runtime
```

### When to use

- Apps or packages that render Mikata JSX.
- Custom component libraries that need lifecycle and context primitives.
- SSR clients that hydrate server-rendered DOM.

### Exports

- `render, hydrate, onMount, onCleanup`
- `show, each, switchMatch, Dynamic, RawHTML`
- `createContext, provide, inject, portal`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `render(fn, container)` | Rendering | Mounts a component tree into a container and returns a disposer. |
| `hydrate(fn, container, options?)` | Hydration | Adopts existing SSR DOM instead of recreating it. |
| `onMount(fn), onCleanup(fn), onError(fn)` | Lifecycle | Run browser work after insertion (inside the owning scope, supporting returned cleanups), teardown on disposal, and handle descendant errors. |
| `show, each, switchMatch, Dynamic` | Control flow | Render conditional, list, branch, and dynamic component regions. show() and each() accept options as the 3rd argument when no fallback is needed. |
| `createContext, provide, inject` | Context | Pass dependencies through the component tree; supports explicit undefined defaults and inject(ctx, fallback). |
| `Suspense, lazy, ErrorBoundary` | Boundaries | Handle async queries/components (Suspense accepts plain JSX children or function children) and rendering failures. |
| `portal, transition, transitionGroup` | Placement | Render into another element, and animate content as it enters and leaves with unified options and reactive list indices. |
| `mergeProps, splitProps, reactiveProps, createDerivedSignal` | Props | Add defaults, forward props and build them in code without losing reactivity. |
| `useEventListener, useInterval, useTimeout, useSubscription` | Lifecycle | SSR-safe listeners, timers and subscriptions that end with their component. |
| `useResizeObserver, useMutationObserver, useIntersectionObserver` | Lifecycle | SSR-safe browser observers accepting Elements, Refs, or reactive getters that disconnect with their component. |
| `installDevTools, installErrorOverlay, reportOverlayError` | Development | Set up the DevTools panel and error overlay when not using render() or hydrate(). |

### Example

```tsx
import { render, show, each, onMount } from '@mikata/runtime';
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

render(() => <TodoList />, document.getElementById('root')!);
```

### Documentation

- [Runtime guide](https://blowerydev.github.io/mikata/core/runtime.md)
- [Control flow](https://blowerydev.github.io/mikata/core/control-flow.md)
- [Boundaries and transitions](https://blowerydev.github.io/mikata/core/boundaries.md)
- [Props and lifecycle helpers](https://blowerydev.github.io/mikata/core/props-lifecycle.md)
- [Rendering and hydration](https://blowerydev.github.io/mikata/core/rendering.md)

---

## @mikata/compiler

Vite plugin and Babel transform that compile JSX into direct DOM operations using @mikata/runtime helpers.

### Install

```bash
pnpm add -D @mikata/compiler
```

### When to use

- Vite apps that write Mikata JSX.
- Tooling that needs the lower-level Babel JSX transform.
- Debugging generated DOM helper output or HMR behavior.

### Exports

- `mikata default Vite plugin`
- `mikataJSXPlugin advanced Babel transform`
- `MikataPluginOptions type`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `mikata(options?)` | Vite plugin | Configures JSX preservation, __DEV__, transform, source maps, and HMR. |
| `MikataPluginOptions.dev` | Option | Enables development diagnostics; on unless Vite runs in production mode. |
| `MikataPluginOptions.hmr` | Option | Enables component hot replacement during Vite serve. |
| `MikataPluginOptions.generate` | Option | Output target: "dom" (default) emits DOM templates; "ssr" emits escaped HTML string emitters. |
| `MikataPluginOptions.runtimeImportSource` | Option | Customizes the module specifier used for compiled runtime helpers. |
| `MikataPluginOptions.serverImportSource` | Option | Customizes the module specifier used for compiled SSR helpers when generate is "ssr". |
| `mikataJSXPlugin` | Babel plugin | Low-level transform used by the Vite plugin. |

### Example

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';

export default defineConfig({
  plugins: [
    mikata({
      dev: process.env.NODE_ENV !== 'production',
      hmr: true,
    }),
  ],
});
```

### Documentation

- [Compiler guide](https://blowerydev.github.io/mikata/core/compiler.md)
- [Installation](https://blowerydev.github.io/mikata/start/install.md)
- [Tooling compiler docs](https://blowerydev.github.io/mikata/tooling/compiler.md)

---

## @mikata/router

Client-side routing with nested layouts, route guards, typed params, typed search params, history adapters, and link components.

### Install

```bash
pnpm add @mikata/router
```

### When to use

- SPAs that need URL state without the full Kit file-router.
- Tests and examples that need memory routing.
- Apps with nested layouts or typed query strings.

### Exports

- `createRouter, defineRoutes, searchParam`
- `provideRouter, routeOutlet, Link`
- `useRouter, useParams, useSearchParams, useGuard`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createRouter(options)` | Router | Creates the router with routes, history mode, base path, guards, and scroll behavior. Guards run on initial load (unless runInitialGuards: false), navigation, and back/forward. navigate() resolves to a NavigationResult status. |
| `defineRoutes(routes)` | Routes | Preserves route definitions and path types. |
| `searchParam` | Search | Defines typed string, number, boolean, enum, and JSON search params. |
| `provideRouter, routeOutlet` | Rendering | Provide router context and render matched route components. |
| `Link` | Navigation | Anchor component with base-aware href, active state, click interception, and lazy-route preload on hover or visibility. |
| `useParams, useSearchParams, useMatch` | Hooks | Read current route state from components. |
| `useRouter, useRoute, useGuard` | Hooks | Get the router, the match that rendered this component, and block or redirect navigation. |
| `createBrowserHistory, createHashHistory, createMemoryHistory` | History | Ready-made history adapters; pass your own to createRouter to replace them. |
| `createTestRouter(options)` | Testing | A router on in-memory history, started at a path you choose. |
| `joinPaths, fillParams, normalizeBase, stripBase, compilePattern, execPattern` | Paths | The path helpers the router uses, for tools built on it. |

### Example

```tsx
import { createRouter, provideRouter, routeOutlet, Link } from '@mikata/router';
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

render(() => <App />, document.getElementById('root')!);
```

### Documentation

- [Client router](https://blowerydev.github.io/mikata/routing/router.md)
- [Kit routing](https://blowerydev.github.io/mikata/routing/kit.md)
- [Layouts](https://blowerydev.github.io/mikata/app/layouts.md)

---

## @mikata/kit

Meta-framework layer for file routes, route manifests, SSR, SSG, loaders, actions, API routes, metadata, and deploy adapters.

### Install

```bash
pnpm add @mikata/kit
```

### When to use

- Apps that want file-based routing and prerendering.
- SSR apps with loaders, actions, sessions, and API routes.
- Static sites that still want a hydrated client.

### Exports

- `mikataKit Vite plugin`
- `@mikata/kit/client mount`
- `@mikata/kit/server renderRoute`
- `@mikata/kit/head useMeta`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `mikataKit(options)` | Vite plugin | Scans routes, emits manifests, injects setup HTML, and runs prerender. |
| `mount(manifest, root, options?)` | Client | Preloads the initial match and hydrates the app. |
| `renderRoute(manifest, { url, request?, cookieHeader?, locals? })` | Server | Runs the action and loaders for a URL (with collision-free layout/index keys and Edge-compatible crypto) and renders it to HTML. |
| `load, useLoaderData` | Data | Server/client data loading with typed route data and per-request locals. |
| `action, Form, useActionData, useSubmission, useFormStatus` | Mutations | Progressively enhanced form submissions with reactive pending status. |
| `useMeta` | Head | Declare titles, descriptions, meta/link/script tags, htmlAttrs, and bodyAttrs from route components. |
| `handle (KitMiddleware)` | Middleware | Optional server-entry middleware hook wrapping API dispatch and SSR rendering with per-request locals. |
| `createBrowserCookies()` | Cookies | The cookies object that loaders receive, backed by document.cookie. |
| `ensureCsrfToken(cookies, options?), provideCsrfToken(token)` | Custom hosts | Create the CSRF cookie and make its token available to Form. renderRoute() and mount() do both. |
| `dispatchApiRoute(url, method, apiRoutes, request)` | Custom hosts | Runs a matching API route, or returns null when there is none. |
| `provideLoaderData, provideActionData, provideFormContext, provideMetaRegistry` | Custom hosts | Supply the data that Kit hooks and Form read, when rendering without mount() or renderRoute(). |

### Example

```ts
import { defineConfig } from 'vite';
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
});
```

### Documentation

- [File routes](https://blowerydev.github.io/mikata/app/file-routes.md)
- [SSR and SSG](https://blowerydev.github.io/mikata/app/ssr-ssg.md)
- [Deployment](https://blowerydev.github.io/mikata/app/deployment.md)

---

## @mikata/server

Server-side renderer that runs Mikata components against a DOM shim, plus an explicit static-string path for trusted escaped HTML emitters.

### Install

```bash
pnpm add @mikata/server
```

### When to use

- Custom SSR integrations outside @mikata/kit.
- Tests or tools that need a server DOM shim.
- Compiled or custom static emitters that return trusted escaped HTML strings directly.
- Streaming SSR with Suspense fallbacks and out-of-order query resolution.

### Exports

- `renderToString, renderToStream, renderToStaticString, installShim`
- `escapeText, escapeAttr`
- `escapeStateScript, renderStateScript`
- `isSSR`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `renderToString(component, options?)` | SSR | Renders a component tree to HTML plus optional query state script using AsyncLocalStorage isolation when available. |
| `renderToStream(component, options?)` | Streaming SSR | Streams the static shell and initial Suspense fallbacks immediately, then flushes each Suspense boundary out-of-order as its queries settle plus the hydration state script. |
| `renderToStaticString(component)` | SSR | Fast path for @mikata/compiler generate: "ssr" or custom string-only SSR emitters that bypass the DOM shim and query collection. |
| `verifyHydration` | Option | Hydrates the generated HTML in the shim to catch SSR/client mismatches. |
| `installShim()` | DOM shim | Installs the minimal DOM implementation used by the renderer. |
| `escapeText(value)` | Serialization | Escapes text content for custom string emitters. |
| `escapeAttr(value)` | Serialization | Escapes attribute values for custom string emitters. |
| `renderStateScript(state, global)` | Serialization | Builds an inline state payload script. |
| `isSSR` | Runtime flag | Reports whether runtime code is executing during server rendering. |
| `runWithRenderLock(fn)` | SSR | Runs fn when no other render is in progress. Do not call renderToString() inside it, because that waits forever. |

### Example

```tsx
import { renderToString } from '@mikata/server';
import { App } from './App';

export async function renderPage(url: string) {
  const { html, stateScript } = await renderToString(() => <App url={url} />, {
    verifyHydration: true,
  });

  return `<!doctype html>
<html>
  <body>
    <div id="root">${html}</div>
    ${stateScript}
    <script type="module" src="/src/entry-client.tsx"></script>
  </body>
</html>`;
}
```

### Documentation

- [Rendering and hydration](https://blowerydev.github.io/mikata/core/rendering.md)
- [SSR and SSG](https://blowerydev.github.io/mikata/app/ssr-ssg.md)

---

## @mikata/store

Structured reactive stores, keyed selectors, shared-cache async queries, mutations, invalidation, and SSR query collection.

### Install

```bash
pnpm add @mikata/store
```

### When to use

- Object-shaped client state that would be awkward as many signals.
- Async data with shared client caching, in-flight deduplication, optimistic updates, retry, and invalidation.
- SSR routes that need to collect query payloads before hydration.

### Exports

- `createStore, createSelector`
- `createQuery, createMutation`
- `createQueryClient, provideQueryClient, useQueryClient`
- `invalidateTags, collectAll`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createStore(initial)` | Store | Creates a reactive object and batched setter with deep read-only protection in dev mode. |
| `createSelector(source)` | Selectors | Efficient keyed boolean checks for selected rows/items. |
| `createQuery(options)` | Async | Fetch state with shared client caching, in-flight dedup, tags, retry, staleTime, keepPreviousData, and hydration. |
| `createQueryClient, provideQueryClient, useQueryClient` | Cache | Create/provide a shared QueryClient with getQueryData, setQueryData, prefetchQuery, and invalidateQueries. |
| `createMutation(options)` | Mutations | Async write state with mutate, throwing mutateAsync, isError/isSuccess, and tag invalidation. |
| `invalidateTags(tags)` | Cache | Marks queries matching a tag or list of tags stale and refetches them. |

### Example

```ts
import { createStore, createQuery, invalidateTags } from '@mikata/store';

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
invalidateTags('users');
```

### Documentation

- [Stores](https://blowerydev.github.io/mikata/state/stores.md)
- [Queries and mutations](https://blowerydev.github.io/mikata/state/queries.md)

---

## @mikata/persist

Storage-backed signals with localStorage, sessionStorage, IndexedDB, serialization, migration, and cross-tab sync support.

### Install

```bash
pnpm add @mikata/persist
```

### When to use

- User preferences that should survive reloads.
- Draft form state and small offline-friendly values.
- Versioned client storage with custom serializers.

### Exports

- `persistedSignal`
- `localStorageAdapter, sessionStorageAdapter`
- `indexedDBStorage`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `persistedSignal(key, initial, options?)` | State | Creates a [get, set, controls] signal synchronized to a storage adapter with optional debounce and onError. |
| `localStorageAdapter` | Storage | Default browser localStorage adapter. |
| `sessionStorageAdapter` | Storage | Per-tab storage adapter. |
| `indexedDBStorage({ dbName?, storeName? })` | Storage | Creates an async IndexedDB-backed storage adapter. |
| `migrate, serialize, deserialize` | Options | Customize versioning and non-JSON values. |

### Example

```ts
import { persistedSignal } from '@mikata/persist';

const [theme, setTheme] = persistedSignal('theme', 'system', {
  version: 1,
  sync: true,
});

setTheme('dark');
console.log(theme());
```

### Documentation

- [Persistence guide](https://blowerydev.github.io/mikata/state/persistence.md)
- [Theming](https://blowerydev.github.io/mikata/ui/theming.md)

---

## @mikata/form

Form state, field props, validation resolvers, nested path helpers, and field-array utilities.

### Install

```bash
pnpm add @mikata/form
```

### When to use

- Forms that need touched/dirty/error state.
- Validation with custom functions or schema-library resolvers.
- Repeatable field groups such as addresses, contacts, and line items.

### Exports

- `createForm, createFieldArray`
- `getPath, setPath`
- `FormOptions, MikataForm, ValidatorSpec`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createForm(options)` | Form | Creates fine-grained field values, typed dot-paths, errors, isSubmitting, input props, async validation, submit, and reset helpers. |
| `form.getInputProps(path, options?)` | Fields | Connects DOM/UI inputs to fine-grained form state. |
| `form.onSubmit(onValid, onInvalid?), form.validateAsync()` | Submit | Validates (including async validators), tracks isSubmitting, and dispatches submit callbacks. |
| `createFieldArray(form, path)` | Arrays | Manages repeatable nested fields. |
| `zodResolver, valibotResolver, yupResolver, joiResolver, superstructResolver` | Resolvers | Validate with a schema library. Each is imported from @mikata/form/resolvers/<library>. |
| `getPath, setPath` | Utilities | Read and write nested values by dotted path. |

### Example

```tsx
import { createForm } from '@mikata/form';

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
}
```

### Documentation

- [Forms guide](https://blowerydev.github.io/mikata/state/forms.md)
- [Model binding](https://blowerydev.github.io/mikata/core/model-binding.md)
- [Inputs](https://blowerydev.github.io/mikata/ui/inputs.md)

---

## @mikata/i18n

Locale switching, reactive translations, interpolation, plural rules, ICU message formatting, and formatter hooks.

### Install

```bash
pnpm add @mikata/i18n
```

### When to use

- Apps with multiple locales or runtime locale switching.
- Messages with variables, plurals, or simple ICU syntax.
- Component trees that need a shared translation context.

### Exports

- `createI18n, provideI18n, useI18n`
- `formatIcu, parseIcu, looksLikeIcu`
- `formatMessage, interpolate`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createI18n(options)` | Instance | Creates locale state, translator, dictionary loading, and formatters. |
| `provideI18n, useI18n` | Context | Share and consume an i18n instance from components. |
| `t(key, params?)` | Translate | Reactive translation function returned by the instance. |
| `formatMessage, interpolate` | Messages | Format templates and replace named values. |
| `formatIcu, parseIcu` | ICU | Format and inspect ICU-like messages. |

### Example

```tsx
import { createI18n, provideI18n, useI18n } from '@mikata/i18n';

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
}
```

### Documentation

- [i18n guide](https://blowerydev.github.io/mikata/state/i18n.md)
- [UI labels and direction](https://blowerydev.github.io/mikata/ui/theming.md)

---

## @mikata/ui

Themeable component library with layout, typography, inputs, buttons, feedback, data display, navigation, overlays, and utility hooks.

### Install

```bash
pnpm add @mikata/ui
```

### When to use

- Apps that need accessible components with one theme system.
- Admin tools, dashboards, and forms that need consistent controls.
- Teams that want utility hooks alongside components.

### Exports

- `ThemeProvider, createTheme, applyThemeToDocument`
- `Button, TextInput, Modal, Table, Tabs`
- `createDisclosure, createClipboard, onHotkeys`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `ThemeProvider, createTheme` | Theme | Provide tokens, color scheme, direction, and component defaults. |
| `defaultTheme, darkTheme, BUILT_IN_COLORS` | Theme | The base tokens, their dark values, and the built-in palette names. |
| `toast` | Feedback | Show, update and dismiss notifications from code. |
| `Layout components` | Layout | Box, Stack, Group, Grid, Flex, Container, AppShell, ScrollArea, and more. |
| `Input components` | Inputs | Text, select, checkbox, slider, date, file, chip, and rating controls. See Component props for all of them. |
| `Overlay components` | Overlays | Modal, Drawer, Popover, Tooltip, HoverCard, Overlay, and Affix. |
| `create* and on* helpers` | Utilities | Disclosure, clipboard, media query, storage, hotkeys, focus trap, and observers. |

### Example

```tsx
import { ThemeProvider, Button, TextInput, Stack } from '@mikata/ui';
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
}
```

### Documentation

- [UI overview](https://blowerydev.github.io/mikata/ui/overview.md)
- [Component props](https://blowerydev.github.io/mikata/ui/components.md)
- [UI utilities](https://blowerydev.github.io/mikata/ui/utilities.md)
- [Theming](https://blowerydev.github.io/mikata/ui/theming.md)
- [Actions](https://blowerydev.github.io/mikata/ui/actions.md)

---

## @mikata/icons

SVG icon primitives, built-in icons, and a createIcon helper compatible with Lucide-style icon node tuples.

### Install

```bash
pnpm add @mikata/icons
```

### When to use

- Buttons, menus, navigation, and status UI that need consistent SVG icons.
- Custom icon sets represented as icon-node tuples.
- Apps that use @mikata/ui icon props.

### Exports

- `createIcon`
- `Copy, Check, Github, Sun, Moon`
- `IconNode, IconProps`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createIcon(node, props?)` | Render | Creates an SVG element from an icon tuple. |
| `ChevronUp, ChevronDown, ChevronLeft, ChevronRight, ExternalLink` | Icons | Direction and link icons. |
| `Info, Warning, CheckCircle, ErrorCircle` | Icons | Status icons. |
| `Check, Close, Copy, Edit, Minus, Plus, Refresh, Search, Trash` | Icons | Action icons. |
| `DotsVertical, Eye, EyeOff, Github, Home, Menu, Monitor, Moon, Settings, Star, Sun, User` | Icons | Menu, visibility, theme and other icons. |
| `IconNode` | Type | Tuple representation of an SVG root and children. |
| `IconProps` | Type | Size, stroke width, class, aria, and SVG attributes. |

### Example

```tsx
import { createIcon, Github } from '@mikata/icons';

export function GitHubLink() {
  return (
    <a href="https://github.com/blowerydev/mikata" aria-label="Mikata on GitHub">
      {createIcon(Github, { size: 18 })}
    </a>
  );
}
```

### Documentation

- [UI actions](https://blowerydev.github.io/mikata/ui/actions.md)
- [UI overview](https://blowerydev.github.io/mikata/ui/overview.md)

---

## @mikata/testing

Vitest-oriented render helpers, DOM queries, event helpers, and flush utilities for Mikata components.

### Install

```bash
pnpm add -D @mikata/testing vitest jsdom
```

### When to use

- Component tests that need a DOM container, accessible queries, and automatic cleanup.
- Event tests that should mirror browser input and focus behavior.
- Reactive and async assertions that need deterministic flushing.

### Exports

- `renderComponent, renderContent, cleanup`
- `fireEvent, waitFor, waitForUpdate, flush`
- `flushSync`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `renderComponent(Component, props?)` | Render | Mounts a component into document.body and returns DOM + accessible query helpers (getByRole, getByLabelText, getByTestId). |
| `renderContent(fn)` | Render | Mounts arbitrary DOM-producing content. |
| `cleanup()` | Lifecycle | Disposes all mounted test trees (ideal for afterEach(cleanup)). |
| `fireEvent` | Events | Dispatches click, input, change, key, focus, blur, and submit events. |
| `waitFor(assertion, options?), waitForUpdate()` | Async | Polls an assertion across reactive flushes, or flushes and awaits one microtask. |
| `flush()` | Sync | Flushes pending reactive work immediately. |

### Example

```tsx
import { describe, expect, it } from 'vitest';
import { renderComponent, fireEvent, waitForUpdate } from '@mikata/testing';
import { Counter } from './Counter';

it('increments on click', async () => {
  const view = renderComponent(Counter, { initial: 0 });

  fireEvent.click(view.get('button'));
  await waitForUpdate();

  expect(view.text()).toContain('1');
  view.dispose();
});
```

### Documentation

- [Testing docs](https://blowerydev.github.io/mikata/tooling/testing.md)
- [Runtime rendering](https://blowerydev.github.io/mikata/core/rendering.md)

---

## @mikata/eslint-plugin

ESLint rules and recommended configs that catch common Mikata component, signal, effect, and Kit route mistakes.

### Install

```bash
pnpm add -D @mikata/eslint-plugin eslint typescript-eslint
```

### When to use

- Apps that want guardrails for setup-runs-once components.
- Teams adopting Mikata signal and cleanup conventions.
- Kit apps that want route-specific lint rules.

### Exports

- `default plugin export`
- `rules named export`
- `configs.recommended, configs.recommended-kit`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `configs.recommended` | Config | Flat config with core Mikata rules under the @mikata/ prefix. |
| `configs.recommended-kit` | Config | The recommended rules plus Kit route rules for redirects and API route exports. |
| `configs.legacy-recommended, configs.legacy-recommended-kit` | Config | The same rule sets in .eslintrc format. |
| `rules` | Rules | Named rule modules for custom ESLint config composition. |
| `rules-of-setup` | Rule | Ensures setup-only APIs run in valid component/scope positions. |
| `require-effect-cleanup` | Rule | Flags effects/listeners/timers without cleanup. |
| `prefer-selector-in-each` | Rule | Warns when repeated rows compare a shared signal to each item key instead of using createSelector(). |

### Example

```js
import tseslint from 'typescript-eslint';
import mikata from '@mikata/eslint-plugin';

export default [
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    ...mikata.configs.recommended,
  },
];
```

### Documentation

- [ESLint docs](https://blowerydev.github.io/mikata/tooling/eslint.md)
- [Runtime lifecycle](https://blowerydev.github.io/mikata/core/runtime.md)

---

## create-mikata

Project scaffolder for Mikata apps with presets, package-manager detection, feature flags, and generated examples.

### Install

```bash
pnpm create mikata my-app
```

### When to use

- Starting a new Mikata app from a maintained template.
- Creating a router, Kit SSR, UI, testing, or full-stack starter.
- Checking how recommended app files are wired together.

### Exports

- `CLI command: create-mikata`
- `--template minimal|spa|ssr|full`
- `--router, --kit, --ui, --testing, --eslint`

### Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `--template <preset>` | Preset | Selects minimal, spa, ssr, or full feature sets. |
| `--router / --kit` | Routing | Adds SPA router or Kit file routing and SSR setup. |
| `--ui / --icons` | Interface | Adds component styles, ThemeProvider, and icon examples. |
| `--form / --i18n / --store` | Features | Adds example code that uses the APIs re-exported by mikata. |
| `--testing / --eslint` | Tooling | Adds Vitest helpers and Mikata lint rules. |
| `--yes, --pm` | Automation | Skips prompts and chooses the install command hint. |

### Example

```shell
pnpm create mikata my-app --template full --pm pnpm
cd my-app
pnpm install
pnpm dev
```

### Documentation

- [Installation](https://blowerydev.github.io/mikata/start/install.md)
- [Project structure](https://blowerydev.github.io/mikata/start/project-structure.md)
- [create-mikata tooling](https://blowerydev.github.io/mikata/tooling/create-mikata.md)
