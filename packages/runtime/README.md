<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/runtime

JSX runtime, DOM renderer, component lifecycle, control flow, context, portals, suspense, lazy loading, and hydration helpers.

## Install

```bash
pnpm add @mikata/runtime
```

## When to use

- Apps or packages that render Mikata JSX.
- Custom component libraries that need lifecycle and context primitives.
- SSR clients that hydrate server-rendered DOM.

## Exports

- `render, hydrate, onMount, onCleanup`
- `show, each, switchMatch, Dynamic, RawHTML`
- `createContext, provide, inject, portal`

## Core APIs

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

## Example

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

## Documentation

- [Runtime guide](https://blowerydev.github.io/mikata/core/runtime)
- [Control flow](https://blowerydev.github.io/mikata/core/control-flow)
- [Boundaries and transitions](https://blowerydev.github.io/mikata/core/boundaries)
- [Props and lifecycle helpers](https://blowerydev.github.io/mikata/core/props-lifecycle)
- [Rendering and hydration](https://blowerydev.github.io/mikata/core/rendering)
- [Package reference](https://blowerydev.github.io/mikata/packages/runtime)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
