<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/reactivity

Fine-grained signals, computed values, effects, scopes, batching, and reactive object proxies.

## Install

```bash
pnpm add @mikata/reactivity
```

## When to use

- Any package or app code that needs state without DOM rendering.
- Shared stores, services, and framework internals.
- Tests that need deterministic flushing with flushSync().

## Exports

- `signal, subscribe, computed, effect, renderEffect`
- `reactive, batch, untrack, on`
- `createScope, onCleanup, flushSync`

## Core APIs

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

## Example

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

## Documentation

- [Reactivity guide](https://blowerydev.github.io/mikata/core/reactivity)
- [Stores](https://blowerydev.github.io/mikata/state/stores)
- [Package reference](https://blowerydev.github.io/mikata/packages/reactivity)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
