# Mikata — App Framework (@mikata/kit)

> File-based routing, layouts, universal & server loaders, form actions, API routes, head metadata, sessions/CSRF, SSR/SSG, and deployment.

## @mikata/kit

Kit is the meta-framework layer: file-based routing, loaders for server-side data fetching, SSR, SSG, and adapters for Node and edge runtimes. One Vite plugin wires it all together.

### File-based routing

Any `.tsx`, `.jsx`, `.ts`, `.js`, or `.mdx` file under `src/routes/` becomes a route. The Mikata compiler only transforms `.tsx` and `.jsx`, so `.mdx` routes need an MDX plugin that outputs Mikata components. Dynamic segments are written as `[id].tsx`; catch-alls as `[...rest].tsx`; nested `_layout.tsx` files wrap their subtree.

```text
src/routes/
  index.tsx            → /
  about.tsx            → /about
  users/
    _layout.tsx        → layout wrapping /users/*
    index.tsx          → /users
    [id].tsx           → /users/:id
  api/
    ping.ts            → /api/ping (API route)
  404.tsx              → not-found fallback
```

### Loaders

A route can export a `load()` function that runs on the server for the initial request and on the client for subsequent navigations. Its return value is made available via `useLoaderData()`. Use a browser-accessible API for this pattern. Put database or filesystem access in a server-only [loader companion](https://blowerydev.github.io/mikata/app/loaders.md) behind a live Kit server.

```tsx
// src/routes/users/[id].tsx
import { useLoaderData, type LoadContext } from '@mikata/kit/loader';

export async function load({ params, signal }: LoadContext) {
  const api = new URL('/users/' + encodeURIComponent(params.id), 'https://api.example.com');
  const response = await fetch(api, { signal });
  if (!response.ok) throw new Error('User unavailable');
  const user = await response.json();
  return { user };
}

export default function UserPage() {
  const data = useLoaderData<typeof load>();
  return <h1>{data()?.user.name}</h1>;
}
```

### SSR and SSG

Kit's Vite plugin server-renders pages in development through your `src/entry-server` file. Production needs a client build, a server build, and an [adapter](https://blowerydev.github.io/mikata/app/deployment.md); the `--kit` scaffold sets up all three. Set `prerender: true` to emit static HTML at build time for every discoverable route; the output in `dist/static/` is ready for GitHub Pages, Netlify, Cloudflare Pages, or any static host.

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';
import { mikataKit } from '@mikata/kit';

export default defineConfig({
  plugins: [
    mikata(),
    // Set prerender: true to emit static HTML during build.
    mikataKit({ prerender: true }),
  ],
});
```

For parametric routes, export `getStaticPaths()` so the prerenderer knows which concrete URLs to render.

```tsx
// src/routes/posts/[slug].tsx
export async function getStaticPaths() {
  return [{ slug: 'welcome' }, { slug: 'getting-started' }];
}

export default function Post() {
  return <article>Project news</article>;
}
```

### Import paths

Each part of Kit has its own import path, so server code stays out of browser bundles.

| Import from | Use in | Main exports |
| --- | --- | --- |
| `@mikata/kit` | vite.config.ts | `mikataKit, scanRoutes` |
| `@mikata/kit/client` | Client entry | `mount, ErrorBoundary` |
| `@mikata/kit/server` | Server entry | `renderRoute` |
| `@mikata/kit/loader` | Route files | `useLoaderData, LoadContext` |
| `@mikata/kit/action` | Route files | `redirect, useActionData, ActionContext` |
| `@mikata/kit/form` | Route files | `Form` |
| `@mikata/kit/head` | Route files | `useMeta` |
| `@mikata/kit/api` | API routes | `ApiContext, ApiHandler` |
| `@mikata/kit/cookies` | Server code | `createCookies, parseCookieHeader, serializeCookie` |
| `@mikata/kit/session` | Server code | `createSessionCookie` |
| `@mikata/kit/csrf` | Components | `useCsrfToken, CSRF_FORM_FIELD, CSRF_HEADER` |
| `@mikata/kit/csrf-server` | Server code | `verifyCsrfFromRequest` |
| `@mikata/kit/adapter-node` | server.js | `createRequestHandler` |
| `@mikata/kit/adapter-edge` | Worker entry | `createFetchHandler` |
| `@mikata/kit/prerender` | Build scripts | `prerender` |

### This site

This documentation site is a Mikata app. It's prerendered to static HTML, deployed to GitHub Pages, and hydrates to a live app on the client. The playground widgets on the `@mikata/ui` pages are interactive islands that wake up on load.

### Where next

- [File routes](https://blowerydev.github.io/mikata/app/file-routes.md) documents the route scanner conventions in depth.
- [Actions & forms](https://blowerydev.github.io/mikata/app/actions.md) covers mutations, validation, CSRF, and redirects.
- [Deployment](https://blowerydev.github.io/mikata/app/deployment.md) compares static, Node, and edge targets.

---

## File routes

Kit turns files under `src/routes` into pages, layouts, API endpoints, and the generated route manifest consumed by the client, server renderer, and prerenderer.

### Route naming

Route paths come from file and folder names. `index.tsx` maps to the parent path, bracket segments become params, and a top-level `404.tsx` is used when no route matches.

```text
src/routes/
  index.tsx              /
  about.tsx              /about
  users/
    index.tsx            /users
    [id].tsx             /users/:id
    [...rest].tsx        /users/*
  api/
    ping.ts              /api/ping
  404.tsx                not-found fallback
```

| Pattern | Generated route |
| --- | --- |
| `index.tsx` | The current folder path, such as `/` or `/users`. |
| `about.tsx` | A static page at `/about`. |
| `[id].tsx` | A dynamic segment exposed as `params.id`. |
| `[...slug].tsx` | A catch-all route exposed as `params['*']`. |
| `_layout.tsx` | A wrapper for the folder subtree, not a URL by itself. |

### Pages

A page route has a default export. Optional named exports such as `load`, `action`, `getStaticPaths`, and `nav` add data loading, form handling, prerender paths, and docs-style navigation metadata.

```tsx
// src/routes/users/[id].tsx
export const nav = {
  title: 'User detail',
  section: 'Users',
  order: 20,
};

export default function UserPage() {
  return <h1>User detail</h1>;
}
```

Route files can use `.tsx`, `.ts`, `.jsx`, `.js`, or `.mdx`. MDX files need their own compile plugin. Change the folder or the extensions with the `routesDir` and `extensions` options of `mikataKit()`.

### Navigation data

Kit collects every `nav` export into `virtual:mikata-nav`, a flat array you can group and sort for a sidebar. `path` is filled in for static routes. A dynamic route exports an array and gives each entry its own `path`. Values must be literals because Kit reads them without running the file.

```tsx
// src/routes/docs/[slug].tsx: one entry per concrete URL
export const nav = [
  { path: '/docs/intro', title: 'Introduction', section: 'Docs', order: 1 },
  { path: '/docs/setup', title: 'Setup', section: 'Docs', order: 2 },
];

// src/components/Sidebar.tsx
import { nav as pages } from 'virtual:mikata-nav';
import { each } from '@mikata/runtime';
import { Link } from '@mikata/router';

export function Sidebar() {
  return <nav>{each(() => pages, (page) => <Link to={page.path}>{page.title}</Link>)}</nav>;
}
```

### API endpoints

A route file with HTTP method exports and no default export becomes an API route. API modules share the same file naming rules as pages, so `src/routes/api/users/[id].ts` handles `/api/users/:id`.

```ts
// src/routes/api/ping.ts
import type { ApiContext } from '@mikata/kit/api';

export function GET({ url }: ApiContext) {
  return Response.json({ ok: true, from: url });
}
```

### Ignored files

Files prefixed with `_` are ignored unless the file is named `_layout`. Use that convention for colocated helpers, server utilities, and component fragments that should not become routes.

### Where next

- [Layouts](https://blowerydev.github.io/mikata/app/layouts.md) covers `_layout.tsx` and nested route outlets.
- [Loaders](https://blowerydev.github.io/mikata/app/loaders.md) shows how params flow into server and client data loading.
- [API routes](https://blowerydev.github.io/mikata/app/api-routes.md) documents method handlers in depth.

---

## Layouts

A `_layout.tsx` file wraps every matching child route in its folder. Layouts are ordinary Mikata components, so they can provide context, render navigation, register metadata, and keep persistent UI around the active page.

### Root layout

Render `routeOutlet()` where the matched child page should appear. The root layout is the usual place for app chrome, providers, global navigation, and shell-level error boundaries.

```tsx
// src/routes/_layout.tsx
import { routeOutlet } from '@mikata/router';

export default function RootLayout() {
  return (
    <>
      <header>Acme</header>
      <main>{routeOutlet()}</main>
    </>
  );
}
```

### Nested layouts

Layouts compose from parent to child. In this tree, requests for `/dashboard/settings` render the root layout, then the dashboard layout, then the settings page.

```text
src/routes/
  _layout.tsx          wraps every page
  dashboard/
    _layout.tsx        wraps /dashboard/*
    index.tsx          /dashboard
    settings.tsx       /dashboard/settings
```

### Metadata in layouts

`useMeta()` works in layouts and pages. Parent tags remain active while the layout is mounted, and child pages can override deduplicated tags such as `title`, descriptions, and canonical links.

```tsx
// src/routes/dashboard/_layout.tsx
import { useMeta } from '@mikata/kit/head';
import { routeOutlet } from '@mikata/router';

export default function DashboardLayout() {
  useMeta({
    title: 'Dashboard - Acme',
    meta: [{ name: 'robots', content: 'noindex' }],
  });

  return <section class="dashboard">{routeOutlet()}</section>;
}
```

### Navigation and recovery

Guards run before the URL changes on programmatic navigation. Their third argument is an abort signal for that attempt. Once a destination commits, Kit aborts obsolete loads and waits for route imports and data. `afterNavigate` observes the commit. To wait for route work, await `router.navigate(to)` and then `router.whenReady()`. Check `router.navigationError()` after it settles.

Guards do not run for the URL the app opens on. Check access in a server loader or action as well, because a visitor can load any URL directly. The [client router guide](https://blowerydev.github.io/mikata/routing/router.md) covers guard order and redirects.

`router.isNavigating()` includes guards. `router.pending()` covers imports and data after commit. Pass `lazyFallback` to show a loading view or `errorFallback(error, retry)` for custom recovery. The default alert offers Retry without adding another history entry.

Outlets swap pages directly. Remove the formerly ignored `transition` option from routes, router configuration and outlet calls. Use `routeOutlet()` without arguments. Component transitions and their types remain available from `@mikata/runtime`.

### Layout boundaries

- Layouts are route modules, so they can use imports shared by their subtree.
- Files named `_layout` do not create standalone URLs.
- Layouts can export a universal loader. If an index page shares its layout’s path, they share one data key and the deepest loader wins.
- Use colocated `_helpers.ts` files for non-route utilities.

### Where next

- [Loaders](https://blowerydev.github.io/mikata/app/loaders.md) explains how matched layouts and pages receive data.
- [Metadata & head](https://blowerydev.github.io/mikata/app/metadata.md) covers the head registry used by layouts and pages.

---

## Loaders

A route module can export `load()` to fetch data before the route renders. The server runs matched loaders for the initial request, serializes their results into the HTML, and the client reuses the same data during hydration.

### Choosing where data runs

> **Keep database credentials in .loader.ts:** A page’s own `load` runs on the server and in the browser. For database access or private credentials, put `load` in a sibling `.loader.ts` or `.loader.js` file and use a type-only import in the page. Only return fields the visitor can see and check authorization on each request.

Pick one loader per page. Layouts can’t have a `.loader` file; their `load` can fetch an API route when it runs in the browser.

During navigation Kit sends a same-origin GET to the page URL with `x-mikata-loader: 1`. Forward `request` and `cookieHeader` to `renderRoute` and return its full result. This requires a live Kit server. Static hosting supports universal loaders backed by a browser-accessible service.

Use queries for reactive keyed data shared across views, form actions for mutations, and API routes for independent HTTP endpoints with their own response format.

### Load context

`LoadContext` includes route params, the URL string, an abort signal and a cookie handle. Loaders can be sync or async and should return JSON-serializable data for the client.

```ts
// src/routes/users/[id].loader.ts
import type { LoadContext } from '@mikata/kit/loader';
import { db } from '../../db';

export async function load({ params, url, cookies }: LoadContext) {
  const tab = new URL(url, 'https://app.example').searchParams.get('tab') ?? 'overview';
  const theme = cookies.get('theme') ?? 'system';
  const user = await db.users.find(params.id);

  if (!user) throw new Error('User unavailable');
  return { user: { name: user.name }, tab, theme };
}
```

Import the loader type in the page to infer the result without bundling database code.

```tsx
// src/routes/users/[id].tsx
import { useLoaderData } from '@mikata/kit/loader';
import type { load } from './[id].loader';

export default function UserPage() {
  const data = useLoaderData<typeof load>();
  return <h1>{data()?.user.name}</h1>;
}
```

| Field | Use |
| --- | --- |
| `signal` | Pass to fetch to cancel work when the page is superseded. |
| `params` | Dynamic route values such as `id` or `params['*']`. |
| `url` | The full request URL, including search params. |
| `cookies` | A request cookie snapshot with queued writes for server responses. |
| `locals` | Per-request locals populated by server middleware (empty object on the client). |

### Reading loader data

`useLoaderData<typeof load>()` returns a read signal for the current route module. Even when a layout and its index page share the same URL path (such as `/`), each receives its own isolated loader data. During client navigation, Kit fetches the new route state and updates loader stores without remounting the whole app shell.

### Errors

During initial rendering, Kit records the failure for that route. The server responds with a `500` status for the rendered request, and the client rethrows the rehydrated error when the route reads its data. During navigation, failed requests show the router’s retry view.

Error messages are embedded in the page, so production builds replace them with `Internal Server Error` and log the original on the server. Mark an error with `expose: true` when its message is meant for the user.

```tsx
export async function load({ params }: LoadContext) {
  const user = await db.users.find(params.id);

  if (!user) {
    // expose: the message is for the user, so production keeps it.
    throw Object.assign(new Error('User not found'), { expose: true });
  }

  return { user: { name: user.name } };
}
```

### Redirects

Current Kit redirects are action-oriented: return `redirect()` from an `action` after a form submission. For loader-time access control, render an appropriate page state or throw and handle it with your route boundary until loader redirects are added.

### Where next

- [Actions & forms](https://blowerydev.github.io/mikata/app/actions.md) covers mutations and redirect responses.
- [Cookies, sessions, CSRF](https://blowerydev.github.io/mikata/app/sessions.md) shows how to read signed session cookies in server code.

---

## Actions & forms

Actions handle mutating route requests. A page route can export `action()`, and Kit calls the leaf route action for non-GET submissions before reloading matched loader data.

### Route action

`ActionContext` gives the action the `Request`, route params, URL, and cookies. Return plain data for validation results or return a `Response` for lower-level control.

```tsx
// src/routes/contact.tsx
import { redirect, useActionData, type ActionContext } from '@mikata/kit/action';
import { Form, useSubmission } from '@mikata/kit/form';

export async function action({ request }: ActionContext) {
  const data = await request.formData();
  const email = String(data.get('email') ?? '');

  if (!email.includes('@')) {
    return { ok: false, fieldErrors: { email: 'Enter an email address.' } };
  }

  await messages.create({ email, body: String(data.get('body') ?? '') });
  return redirect('/contact?sent=1');
}

function SubmitButton() {
  const submission = useSubmission();
  return (
    <button type="submit" disabled={submission.isSubmitting()}>
      {submission.isSubmitting() ? 'Sending...' : 'Send'}
    </button>
  );
}

export default function Contact() {
  const result = useActionData<typeof action>();

  return (
    <Form method="post">
      <input name="email" aria-invalid={!!result()?.fieldErrors?.email} />
      <textarea name="body" />
      <SubmitButton />
    </Form>
  );
}
```

An action only runs on the server, but its code and imports are part of the page module and are included in the browser bundle. Don’t write secrets in it. Put database code that can’t be bundled for a browser in an [API route](https://blowerydev.github.io/mikata/app/api-routes.md), which is never sent to the browser.

### Progressive forms & submission status

`<Form>` renders a real HTML form. With JavaScript loaded, it intercepts the submit, sends a fetch request, updates action and loader stores, and follows redirects through the router. Call `useSubmission()` (or its alias `useFormStatus()`) inside the form to read reactive `isSubmitting()`, `method()`, `action()`, and `formData()` signals while a submission is in flight. Without JavaScript, the browser submits the form normally.

```tsx
<Form method="delete" action="/projects/123">
  <button type="submit">Delete project</button>
</Form>
```

### Validation data

`useActionData<typeof action>()` returns a read signal for the latest result from the current route action. It is cleared on navigation so stale validation messages do not follow the user to a different page.

### Redirects and cookies

Use `redirect('/path')` after successful mutations. Cookie writes queued through the action context are appended to the response, including redirect responses.

The URL becomes the `Location` header, so it is a real URL: when the app is mounted under a router `base`, include it (`redirect('/docs/thanks')`). Enhanced submits follow in-app targets through the router and use a full navigation for anything else, such as another origin during an OAuth flow.

### Errors

A thrown action is recorded for the route and the response status becomes `500`. In production the browser only receives a generic `Internal Server Error` message and the real error is logged on the server. To show a message to the user, set `expose: true` on the error, or return field errors as action data like the example above. Enhanced submits that fail without a per-route result (a CSRF `403`, an oversized body, a crashed render) surface as an action error too.

### CSRF

Kit uses a double-submit CSRF token for page actions. The `Form` component injects the hidden token and sends the matching header for enhanced requests. API routes are separate and should apply their own protection when they accept browser credentials.

The token cookie is signed. Set `MIKATA_CSRF_SECRET` (or pass `csrf: { secret }` to `renderRoute`) in production so every server instance, and the next deploy, accepts tokens issued by the others. Without it Kit falls back to a per-process key and warns once in production.

### Where next

- [Loaders](https://blowerydev.github.io/mikata/app/loaders.md) covers the data refresh that follows successful submissions.
- [Cookies, sessions, CSRF](https://blowerydev.github.io/mikata/app/sessions.md) shows login and logout patterns.

---

## API routes

API routes are route files that export HTTP method handlers instead of a default component. They run before page rendering in Node and edge adapters and return standard Fetch `Response` objects.

### Method handlers

Export `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, or `OPTIONS`. A module with method exports and no default export is treated as an API endpoint.

```ts
// src/routes/api/users/[id].ts
import type { ApiContext } from '@mikata/kit/api';

export async function GET({ params }: ApiContext) {
  const user = await db.users.find(params.id);

  if (!user) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  return Response.json({ user });
}

export async function PATCH({ request, params }: ApiContext) {
  const patch = await request.json();
  const user = await db.users.update(params.id, patch);
  return Response.json({ user });
}
```

### Context

`ApiContext` includes the request, params, current URL, and cookie handle. Dynamic route naming works the same way it does for pages, including catch-all params as `params['*']`.

| Behavior | What Kit does |
| --- | --- |
| Unsupported method | Returns `405` with an `Allow` header. |
| `HEAD` without a handler | Runs `GET` and sends its status and headers with no body. |
| Cookie writes | Appends queued `Set-Cookie` headers to the response. |
| Layouts | Skipped. API routes do not render page components. |
| CSRF | Not applied automatically. Protect credentialed APIs with `verifyCsrfFromRequest()` from [@mikata/kit/csrf-server](https://blowerydev.github.io/mikata/app/sessions.md). |

### Cookies

Cookie helpers work in API routes just like actions. Use them for session endpoints, preference endpoints, or small server-side flags.

```ts
import type { ApiContext } from '@mikata/kit/api';

export function POST({ cookies }: ApiContext) {
  cookies.set('seen-api', '1', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
  });

  return Response.json({ ok: true });
}
```

### Deployment notes

API routes require a runtime that can execute server code. They work with the Node and edge adapters, but a fully static prerendered build only emits page HTML and client assets.

### Where next

- [Cookies, sessions, CSRF](https://blowerydev.github.io/mikata/app/sessions.md) covers signed session helpers.
- [Deployment](https://blowerydev.github.io/mikata/app/deployment.md) compares static, Node, and edge targets.

---

## Metadata & head

Kit provides a small head registry through `useMeta()`. Metadata is collected during SSR, written into prerendered HTML, and kept in sync on the client during navigation.

### Route metadata

Call `useMeta()` inside a layout or page. Pass a plain object for static tags or a function when the tags should update from reactive state.

```tsx
import { useMeta } from '@mikata/kit/head';

export default function ProductPage() {
  const product = useProduct();

  useMeta(() => ({
    title: `${product().name} - Acme`,
    description: product().summary,
    htmlAttrs: { lang: 'en' },
    bodyAttrs: { 'data-page': 'product' },
    meta: [{ property: 'og:type', content: 'product' }],
    link: [{ rel: 'canonical', href: `/products/${product().slug}` }],
    script: [
      {
        id: 'product-ld',
        type: 'application/ld+json',
        children: JSON.stringify({ '@type': 'Product', name: product().name }),
      },
    ],
  }));

  return <h1>{product().name}</h1>;
}
```

### Supported descriptors

| Field | Output |
| --- | --- |
| `title` | Sets the document `<title>`. |
| `description` | Writes a `name="description"` meta tag. |
| `meta` | Writes custom meta tags such as Open Graph or robots. |
| `link` | Writes link tags such as canonical, preload, or alternate. |
| `script` | Writes script tags (such as JSON-LD structured data, safely escaping `</script>`; deduplicated by `id`). |
| `htmlAttrs` / `bodyAttrs` | Merges attributes onto `<html>` and `<body>` during SSR and restores previous values on client navigation cleanup. |

### Deduplication

On the client, Kit owns tags marked with `data-mikata-head`. Titles, named meta tags, property meta tags, HTTP-equivalent meta tags, and canonical links are deduplicated so deeper pages can override layout defaults cleanly.

### Pre-hydration assets

The Vite plugin can inject render-blocking styles, color-scheme initialization, and code that must run before the first paint. `preHydrate` takes a function, or an array of functions, and inlines its source into the page. Each function must be self-contained: no imports, closures, or `await`.

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';
import { mikataKit } from '@mikata/kit';

export default defineConfig({
  plugins: [
    mikata(),
    mikataKit({
      css: '/src/styles.css',
      colorSchemeInit: true,
      // Inlined into <head>, so it must not use imports or outer variables.
      preHydrate: () => {
        const density = localStorage.getItem('density');
        if (density) document.documentElement.dataset.density = density;
      },
    }),
  ],
});
```

`colorSchemeInit` reads `localStorage['mikata-color-scheme']`, falls back to the system preference, and sets `data-mkt-color-scheme` on `<html>`. Pass an object with `storageKey`, `attribute`, or `fallback` to change that. The storage key must match the one your theme toggle writes.

### Where next

- [Layouts](https://blowerydev.github.io/mikata/app/layouts.md) shows how layout metadata combines with page metadata.
- [SSR, SSG, adapters](https://blowerydev.github.io/mikata/app/ssr-ssg.md) covers how head tags are spliced into rendered HTML.

---

## Cookies, sessions, CSRF

Kit exposes request-aware cookie helpers to loaders, actions, and API handlers. The session helper builds on those cookies with signed values for common login flows.

### Cookies

The `cookies` handle supports `get`, `set`, `delete`, and outgoing queued writes. Reads come from the request snapshot. Writes are appended to the server response as `Set-Cookie` headers.

### Signed sessions

`createSessionCookie()` signs JSON payloads with HMAC. Keep session payloads small, store only data you are comfortable sending to the browser, and prefer IDs over full user records.

```ts
// src/session.ts
import { createSessionCookie } from '@mikata/kit/session';

export const sessionCookie = createSessionCookie<{
  userId: string;
}>({
  name: 'acme_session',
  secret: process.env.SESSION_SECRET!,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/',
  },
});
```

### Login action

Commit a session in an action, queue the cookie, then redirect. The helper also accepts an array of secrets so you can rotate signing keys while still reading older cookies.

```tsx
// src/routes/login.tsx
import { redirect, type ActionContext } from '@mikata/kit/action';
import { sessionCookie } from '../session';

export async function action({ request, cookies }: ActionContext) {
  const data = await request.formData();
  const user = await verifyLogin(data);

  if (!user) {
    return { ok: false, message: 'Invalid email or password.' };
  }

  sessionCookie.commit({ userId: user.id }, cookies);
  return redirect('/dashboard');
}
```

### Logout action

Delete the cookie with the same path and domain options used when it was created, then redirect to a public page.

```tsx
import { redirect, type ActionContext } from '@mikata/kit/action';
import { sessionCookie } from '../session';

export async function action({ cookies }: ActionContext) {
  sessionCookie.destroy(cookies);
  return redirect('/login');
}
```

### Server-only boundaries

The session helper uses `node:crypto`. Read and write sessions in `.loader.ts` files, actions, API routes, or the server entry. Browser builds replace the helper with a stub that does nothing, but the rest of a route module, including the code of its `action`, is part of the browser bundle, so never write a secret in it. Edge hosts must provide `node:crypto`. HttpOnly cookies are intentionally invisible to browser-side loaders and client components.

### CSRF

Page actions use a double-submit CSRF token. Kit issues a `mikata_csrf` cookie, `<Form>` adds a hidden `_csrf` field, and enhanced submissions send `X-Mikata-CSRF`. API routes are not covered by this automatic action protection.

The cookie is signed. In production, set `MIKATA_CSRF_SECRET` or pass `csrf.secret` to `renderRoute()`. Every instance needs the same value.

If you write a plain `<form>` for a page action, add the token yourself with `useCsrfToken()`.

```tsx
import { CSRF_FORM_FIELD, useCsrfToken } from '@mikata/kit/csrf';

export function SubscribeForm() {
  const token = useCsrfToken();
  return (
    <form method="post" action="/newsletter">
      <input type="hidden" name={CSRF_FORM_FIELD} value={token} />
      <input name="email" type="email" />
      <button type="submit">Subscribe</button>
    </form>
  );
}
```

`csrf={false}` on `<Form>` only leaves the token out. Page actions still require it and answer `403`, so use the option for forms that post to an API route or another site.

API routes that rely on cookies for authentication should check the token too. Send it as a form field or in the `X-Mikata-CSRF` header.

```ts
// src/routes/api/preferences.ts
import type { ApiContext } from '@mikata/kit/api';
import { verifyCsrfFromRequest } from '@mikata/kit/csrf-server';

export async function POST({ request, cookies }: ApiContext) {
  if (!(await verifyCsrfFromRequest(request, cookies))) {
    return Response.json({ error: 'Invalid CSRF token' }, { status: 403 });
  }
  return Response.json({ ok: true });
}
```

### Where next

- [Actions & forms](https://blowerydev.github.io/mikata/app/actions.md) covers form submissions and redirects.
- [API routes](https://blowerydev.github.io/mikata/app/api-routes.md) shows server endpoints that can also read and write cookies.

---

## SSR, SSG, adapters

Kit can render routes per request, prerender them to static HTML during build, or do both in the same project. The same generated route manifest powers each mode.

### Server rendering

`renderRoute()` resolves the matched route modules, runs mutating actions when needed, runs matched loaders, collects metadata, and returns HTML plus serialized route state.

```tsx
// src/entry-server.tsx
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

// The prerenderer walks `routes`; the adapters and the dev server
// dispatch `apiRoutes` before rendering a page.
export const { routes, apiRoutes } = manifest;
```

Pass the whole manifest, not just its `routes`. It also carries the not-found page and Vite's `base`. The HTML template needs two markers. Kit puts head tags at `<!--mikata-head-->` (or before `</head>` if it is missing) and the page at `<!--ssr-outlet-->`.

```html
<!-- index.html -->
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
</html>
```

### Streaming SSR & concurrent requests

`renderToString()` uses `AsyncLocalStorage` when available so concurrent SSR requests resolve async queries in parallel without blocking one another. For streaming responses, `renderToStream(component, options?)` returns a Web `ReadableStream<Uint8Array>` that flushes the unwrapped static shell and initial `<Suspense>` fallbacks immediately, then streams each `<Suspense>` boundary out-of-order as its own queries settle followed by the hydration state script.

### Server middleware

Export an optional `handle` function (typed `KitMiddleware`) from `entry-server.tsx` — or pass `middleware` to `createRequestHandler()` / `createFetchHandler()` — to inspect requests, populate `ctx.locals` (forwarded to loaders, actions, and API routes), short-circuit auth redirects, or add response headers across Node, Edge, and dev servers. Both CSRF and signed cookie sessions use runtime-agnostic crypto with no `node:crypto` dependency.

### String emitters

`renderToStaticString()` is the fast path for `@mikata/compiler` builds using `generate: 'ssr'` or custom renderers that emit escaped HTML strings directly. It bypasses the DOM shim, query collection, and hydration verification while keeping the SSR runtime flag active during the render. Use `renderToString()` when you need DOM-shim component SSR, query collection, or hydration verification. HTML from `generate: 'ssr'` does not mark where each dynamic part starts and ends, so it suits pages without client code: `hydrate()` builds some of its elements again, and reports that in development. Use `escapeText()` and `escapeAttr()` whenever hand-written string output includes user data.

```ts
import { escapeText, renderToStaticString } from '@mikata/server';

export function renderRows(rows: Array<{ label: string }>) {
  return renderToStaticString(() => {
    let html = '<ul>';
    for (const row of rows) {
      html += `<li>${escapeText(row.label)}</li>`;
    }
    return html + '</ul>';
  });
}
```

### Hydration

The client entry mounts the generated manifest into the server-rendered root. Loader data, action data, route errors, CSRF state, and head state are reconnected before interactive navigation begins.

```tsx
// src/entry-client.tsx
import { mount } from '@mikata/kit/client';
import * as manifest from 'virtual:mikata-routes';

mount(manifest, document.getElementById('root')!);
```

`mount()` takes the client router options, such as `beforeNavigate`, `scrollBehavior`, and `errorFallback`, plus two of its own. `hydrate: false` renders from scratch. `defer` delays hydration: `'css'` waits for stylesheets, `'load'` for the window load event, `'idle'` for an idle period, and an async function for anything else. The returned `ready` promise settles when the page is interactive.

If the client renders something else than the server did, hydration repairs the page. In development it also logs a warning that says where and how the two differ. The usual causes are dates, random values and checks for the browser. Differing attributes are repaired without a warning.

JSX passed in a prop, as in `<Card title={<input />}>`, does not reuse the server's elements. It is built again, so text typed into it before hydration, focus and playing media start over. Pass it as children to keep them. The content of a `Modal` or `Drawer` that starts open is not in the server's HTML.

### Static generation

The prerenderer discovers route leaves and renders concrete URLs to `dist/static`. Static routes are discovered automatically. Parametric routes need `getStaticPaths()` or explicit paths in plugin config.

```tsx
// src/routes/blog/[slug].tsx
export async function getStaticPaths() {
  const posts: { slug: string }[] = await getPosts();
  return posts.map((post) => ({ slug: post.slug }));
}
```

Prerendering normally runs at the end of the server build. Use `@mikata/kit/prerender` directly when a separate script decides which URLs to write.

```js
// scripts/prerender.mjs, run after both Vite builds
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
});
```

### Plugin options

Configure SSR and prerendering in `mikataKit()`. The default output pairs a client build with prerendered HTML, but Node and edge adapters can render missed or dynamic routes at request time.

```ts
mikataKit({
  // Path without an extension. This is the default.
  ssr: { entry: 'src/entry-server' },
  prerender: {
    outDir: 'dist/static',
    clientDir: 'dist/client',
    fallback: 'error',
  },
})
```

### Adapter behavior

| Adapter | Use it for |
| --- | --- |
| Node | Asset serving, SSR, API routes, enhanced forms, body limits, and redirects. |
| Edge | Fetch-style runtimes where the platform serves static assets. |
| Static | Prebuilt HTML and client assets with no server execution. |

### Cache implications

Prerendered pages can be cached like static files. SSR responses depend on request cookies, actions, loaders, and API data, so set cache headers in your adapter or hosting layer based on the data each route reads.

### Where next

- [Deployment](https://blowerydev.github.io/mikata/app/deployment.md) turns these modes into host-specific recipes.
- [Metadata & head](https://blowerydev.github.io/mikata/app/metadata.md) explains how SSR head tags are collected.

---

## Deployment

Choose the deployment shape from the features your app needs. Static hosts are ideal for prerendered pages, Node is the most complete server target, and edge runtimes fit Fetch-style deployments.

### Static hosts

Enable prerendering and publish `dist/static`. This works for GitHub Pages, Netlify static output, Cloudflare Pages static output, and any host that serves files.

```ts
// vite.config.ts
mikataKit({
  prerender: {
    outDir: 'dist/static',
    clientDir: 'dist/client',
    notFoundHtml: true,
  },
})
```

- Use `getStaticPaths()` for dynamic routes.
- API routes and server actions need a server runtime.
- Emit `404.html` when the host supports static not-found pages.

### Node server

Use the Node adapter when you need SSR, API routes, form actions, redirects, cookies, or server-only dependencies. The adapter serves built client assets and dispatches dynamic requests through Kit.

```js
// server.js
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

createServer(handler).listen(Number(process.env.PORT) || 3000);
```

Request bodies are limited to 1 MiB. Raise `maxBodyBytes` for larger uploads. Set `MIKATA_CSRF_SECRET` to one value shared by every instance, otherwise form submissions fail after a restart or when another instance receives them.

### Edge runtime

Use the edge adapter for platforms that call a Fetch handler. The platform should serve static assets; the adapter handles SSR, API dispatch, enhanced forms, redirects, and cookies for dynamic requests. It reads no files, so bundle the built `index.html` as a string.

```ts
// worker.ts (Cloudflare Workers with an ASSETS binding)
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
};
```

Kit's server renderer and session helper import `node:crypto`, so the host must provide that module. On Cloudflare Workers, enable the `nodejs_compat` flag. Exclude the built `index.html` from the asset binding, or requests for `/` receive the empty template. Your host sets its own body size limit; the edge adapter does not add one.

### Host checklist

| Need | Recommended target |
| --- | --- |
| Marketing site or docs | Prerendered static output. |
| Login, sessions, mutations | Node or edge runtime. |
| Server-only Node libraries | Node runtime. |
| Global low-latency SSR | Edge runtime, if it provides node:crypto and your dependencies are Fetch-compatible. |

### Where next

- [SSR, SSG, adapters](https://blowerydev.github.io/mikata/app/ssr-ssg.md) explains the render modes behind each recipe.
- [Project structure](https://blowerydev.github.io/mikata/start/project-structure.md) shows the generated entry files for Kit apps.
