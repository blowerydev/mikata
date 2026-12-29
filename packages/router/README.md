<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/router

Client-side routing with nested layouts, route guards, typed params, typed search params, history adapters, and link components.

## Install

```bash
pnpm add @mikata/router
```

## When to use

- SPAs that need URL state without the full Kit file-router.
- Tests and examples that need memory routing.
- Apps with nested layouts or typed query strings.

## Exports

- `createRouter, defineRoutes, searchParam`
- `provideRouter, routeOutlet, Link`
- `useRouter, useParams, useSearchParams, useGuard`

## Core APIs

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

## Example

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

## Documentation

- [Client router](https://blowerydev.github.io/mikata/routing/router)
- [Kit routing](https://blowerydev.github.io/mikata/routing/kit)
- [Layouts](https://blowerydev.github.io/mikata/app/layouts)
- [Package reference](https://blowerydev.github.io/mikata/packages/router)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
