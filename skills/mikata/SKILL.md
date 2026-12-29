---
name: mikata
description: Build and debug web applications with the Mikata UI framework (signals, compiled JSX without virtual DOM, setup-once components, @mikata/router, @mikata/kit SSR/SSG, @mikata/store, @mikata/form, @mikata/i18n, and @mikata/ui). Use whenever writing, reviewing, or migrating Mikata code.
---

# Mikata Framework Guide

Mikata uses fine-grained signals, reactive proxies, JSX compiled to direct DOM operations (no virtual DOM), and setup-once component functions. It is **not** React, Vue, or SolidJS.

## Core Mental Model

- **Components run once.** A component function is a setup function, not a render function. It runs once to create DOM nodes and attach fine-grained reactive bindings. It is never called again.
- **No virtual DOM.** JSX compiles via `@mikata/compiler` into cloned HTML templates and targeted DOM effects.
- **Signals are `[getter, setter]` tuples.** Read by calling the getter (`count()`), never `count.value` and never bare `count`.
- **Reactive proxies for objects.** Use `reactive(obj)` for mutable nested objects/arrays; use `signal()` for standalone primitives or replaced values.
- **Control flow uses functions, not components.** Use `show()`, `each()`, `switchMatch()`, and `portal()` from `@mikata/runtime` (or `mikata`), never `<Show>`, `<For>`, or `items().map(...)` for reactive lists.
- **Never destructure component `props`.** The compiler emits getter properties for JSX attributes; destructuring (`const { label } = props`) snapshots the value once and breaks reactivity. Read `props.label` inside JSX, `computed()`, or `effect()`. Use `mergeProps`, `splitProps`, or `reactiveProps` when constructing props outside JSX.
- **Scoped cleanup and ownership.** Everything created inside an `effect()` run (nested effects, `onCleanup()`, `use*` listener helpers) is disposed before the next run and when the effect disposes. Inside a component body, use `onCleanup()` (returning from a component returns JSX, not a cleanup).
- **SSR safety.** Call browser-only APIs (`window`, `document`, and `@mikata/ui` helpers like `createMediaQuery`, `createViewportSize`, `onWindowEvent`, `onScrollLock`) inside `onMount()`, which never runs on the server.

## Common Mistakes (WRONG vs RIGHT)

```tsx
// WRONG: React hooks, Vue .value, destructured props, JSX control-flow components
function BadCounter({ initial }: { initial: number }) {
  const [count, setCount] = useState(initial);
  const doubled = ref(0);
  doubled.value = count * 2;
  return <Show when={count > 0}><span>{count}</span></Show>;
}
```

```tsx
// RIGHT: Mikata setup-once component, signal getter calls, function control flow, reactive props
import { signal, computed, show } from 'mikata';

function Counter(props: { initial: number }) {
  const [count, setCount] = signal(props.initial);
  const doubled = computed(() => count() * 2);

  return (
    <div>
      <button onClick={() => setCount((n) => n + 1)}>
        {count()} (doubled: {doubled()})
      </button>
      {show(() => count() > 0, () => <span>Positive</span>)}
    </div>
  );
}
```

Key gotchas:
- **`each()` with `{ key }`:** Keyed rows reuse DOM nodes and keep the *first* item object they rendered with. For mutable fields inside keyed rows, read from reactive state (a signal, reactive proxy, or store) or omit `key` to key by item reference.
- **`createStore()` state is read-only outside `setState`:** Direct mutation (`store.user.name = 'Bob'`) throws in dev. Use `setState(...)` for stores, or `reactive()` for direct mutation.
- **`Suspense` children must be a factory:** Pass `() => <UserProfile />`, not `<UserProfile />`, so queries created inside register with the boundary.
- **`@mikata/ui` naming convention:** `create*` returns reactive state (`createDisclosure`), `on*` attaches a scoped side effect (`onHotkeys`, `onClickOutside`), `use*` is reserved for context consumers (`useTheme`, `useUILabels`), and bare names are pure utilities (`mergeClasses`, `mergeRefs`). Do not use deprecated `useDisclosure` / `useClickOutside` aliases in new code.

## Critical Differences from Other Frameworks

| Area | Mikata | React / Vue / SolidJS |
|---|---|---|
| Component execution | Setup once; never re-runs | React re-runs on every render |
| Reactive primitive | `const [x, setX] = signal(0); x()` | Not `useState`, not Vue `x.value` |
| Props | Access `props.x` directly; never destructure | React destructures props |
| Conditionals & lists | `show(cond, fn)`, `each(list, fn)`, `switchMatch(...)` | Not `<Show>` / `<For>` (Solid), not `v-if` / `v-for` (Vue), not `arr.map()` |
| Portals & bindings | `portal(fn, target)`, `model(get, set)` | Not `<Portal>`, not `v-model` |
| Deep objects | `reactive({ ... })` proxy or `createStore()` | Solid has no `model()`; Vue uses `.value` |

## Setup & TypeScript

Compiled JSX imports `@mikata/runtime` and `@mikata/reactivity` directly, so install both alongside `mikata`:

```bash
pnpm add mikata @mikata/runtime @mikata/reactivity
pnpm add -D @mikata/compiler
```

In `tsconfig.json`, set `"jsx": "preserve"` and `"jsxImportSource": "mikata"` (or `"@mikata/runtime"` if not using the umbrella package). In `vite.config.ts`, add `mikata()` from `@mikata/compiler`.

## Reference Files (Progressive Disclosure)

Read only the reference file(s) relevant to the current task:

| Reference | Read when |
| --- | --- |
| [`references/start.md`](references/start.md) | Setting up a new Mikata project, choosing packages, or answering general questions. |
| [`references/core.md`](references/core.md) | Writing components, signals/effects, control flow, hydration, or client-side routing. |
| [`references/kit.md`](references/kit.md) | Building full-stack or SSR/SSG apps with @mikata/kit. |
| [`references/state.md`](references/state.md) | Managing app state, async data fetching, storage persistence, translations, or forms. |
| [`references/ui.md`](references/ui.md) | Styling, theming, choosing @mikata/ui components, or using UI utility helpers. |
| [`references/ui-props.md`](references/ui-props.md) | Looking up exact prop names, types, or defaults for any @mikata/ui component. |
| [`references/tooling.md`](references/tooling.md) | Configuring Vite/TypeScript/ESLint, scaffolding apps, writing component tests, or debugging. |
| [`references/packages.md`](references/packages.md) | Checking exact package exports, install commands, or API signatures across packages. |

Online docs index: https://blowerydev.github.io/mikata/llms.txt
