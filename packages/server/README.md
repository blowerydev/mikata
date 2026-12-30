<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/server

Server-side renderer that runs Mikata components against a DOM shim, plus an explicit static-string path for trusted escaped HTML emitters.

## Install

```bash
pnpm add @mikata/server
```

## When to use

- Custom SSR integrations outside @mikata/kit.
- Tests or tools that need a server DOM shim.
- Compiled or custom static emitters that return trusted escaped HTML strings directly.
- Streaming SSR with Suspense fallbacks and out-of-order query resolution.

## Exports

- `renderToString, renderToStream, renderToStaticString, installShim`
- `escapeText, escapeAttr`
- `escapeStateScript, renderStateScript`
- `isSSR`

## Core APIs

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

## Example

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

## Documentation

- [Rendering and hydration](https://blowerydev.github.io/mikata/core/rendering)
- [SSR and SSG](https://blowerydev.github.io/mikata/app/ssr-ssg)
- [Package reference](https://blowerydev.github.io/mikata/packages/server)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
