<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# mikata

Umbrella package that re-exports the most common app APIs from reactivity, runtime, router, store, form, i18n, and icons.

## Install

```bash
pnpm add mikata @mikata/runtime @mikata/reactivity
pnpm add -D @mikata/compiler
```

## When to use

- App code that wants one simple import surface.
- Docs, tutorials, and starter templates where copy-paste clarity matters.
- Small apps that are not trying to trim every optional dependency boundary.

## Exports

- `signal, computed, render, show, each`
- `createRouter, Link, routeOutlet`
- `createStore, createQuery, createForm`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `signal, computed, effect` | Reactivity | Core signal primitives from @mikata/reactivity. |
| `render, hydrate, show, each` | Runtime | DOM rendering and JSX control-flow helpers from @mikata/runtime. |
| `createRouter, Link, routeOutlet` | Routing | Client routing APIs from @mikata/router. |
| `createStore, createQuery` | State | Structured state and async query helpers from @mikata/store. |
| `createForm, createI18n, createIcon` | Features | Common form, i18n, and icon helpers. |

## Example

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

## Documentation

- [Choosing packages](https://blowerydev.github.io/mikata/start/choosing-packages)
- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity)
- [Runtime](https://blowerydev.github.io/mikata/core/runtime)
- [Package reference](https://blowerydev.github.io/mikata/packages/mikata)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
