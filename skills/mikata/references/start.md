# Mikata — Start & FAQ

> Installation, project structure, package selection, first app, and common questions.

## Introduction

Mikata is a UI framework built on three ideas: **signals**, **no virtual DOM**, and **components that run exactly once**. Together they add up to code that's easier to write, cheaper to run, and simpler to reason about.

### Signals, not re-renders

State lives in signals. When a signal changes, Mikata updates the exact DOM nodes that read it - no component re-renders, no diffing, no stale closures. The component function runs once on mount and never again. That's it.

```tsx
import { signal, computed } from 'mikata';

const [count, setCount] = signal(0);
const doubled = computed(() => count() * 2);

// Call the getter to read. Call the setter to write.
// The signal tracks reads automatically - no dependency arrays.
```

### JSX, compiled

Mikata's JSX is transformed at build time into real DOM operations by `@mikata/compiler`. There is no virtual DOM. Writing a reactive expression like `{count()}` in JSX creates a surgical binding that only updates that text node when the signal fires.

### Where to next

- [Why Mikata](https://blowerydev.github.io/mikata/start/why-mikata.md) - design goals, tradeoffs, and when to reach for another tool.
- [Install](https://blowerydev.github.io/mikata/start/install.md) - bootstrap a new app with `create-mikata`.
- [Your first app](https://blowerydev.github.io/mikata/start/first-app.md) - a working todo list in one file.
- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) - signals, computed, effects in depth.
- [Package reference](https://blowerydev.github.io/mikata/packages/mikata.md) - the umbrella exports available from `mikata`.

---

## Why Mikata

Mikata is for teams that want JSX, TypeScript, and package-level composition without a virtual DOM runtime. Components set up DOM and reactive bindings once; signals carry updates directly to the places that read them.

### Design goals

- **Precise updates.** Signal reads become dependencies, so changing state updates the text, attribute, list, or branch that depends on it.
- **Small mental model.** Component functions run on mount. State changes do not re-enter the component body, so dependency arrays and stale render closures are not part of day-to-day work.
- **Use only what you need.** The `mikata` package re-exports the main stack, while focused packages such as `@mikata/reactivity`, `@mikata/router`, and `@mikata/ui` are available when a package boundary matters.
- **Framework path when you want it.** Start with a Vite app, add client routing, or choose Kit for file routes, SSR, metadata, and API routes.

```tsx
import { signal } from 'mikata';

function Counter() {
  const [count, setCount] = signal(0);

  // Counter runs once. The text binding below updates when count changes.
  return <button onClick={() => setCount(count() + 1)}>{count()}</button>;
}
```

### Tradeoffs

Mikata optimizes for compiled JSX and signal-driven DOM bindings. That makes updates direct, but it also means some React habits do not apply. Component bodies are setup functions, not render functions. Put reactive reads in JSX, `computed`, `effect`, or helpers such as `show` and `each`.

The ecosystem is intentionally modular and still smaller than React, Vue, or Svelte. If your project depends on a large third-party component marketplace, a mature meta-framework ecosystem, or React-specific libraries, budget time for adapters or choose that ecosystem directly.

### Good fits

- Interactive dashboards, tools, and internal products.
- Apps that benefit from fine-grained updates and predictable state.
- Projects that want TypeScript-first JSX without virtual DOM diffing.
- SSR or static routes where Kit's file routes match the deployment.

### When to choose something else

- You need React-only libraries with no practical wrapper.
- Your team wants component functions to re-run on every update.
- You need a larger existing hiring, plugin, or design-system ecosystem.
- You are building mostly server-rendered HTML with very little client state.

### Where next

- [Installation](https://blowerydev.github.io/mikata/start/install.md) gets a project running.
- [Choosing packages](https://blowerydev.github.io/mikata/start/choosing-packages.md) maps features to packages and scaffold flags.
- [Components & JSX](https://blowerydev.github.io/mikata/core/runtime.md) explains the run-once component model in more depth.

---

## Installation

### Scaffold a new project

The fastest way to get started is `create-mikata`, an interactive scaffolder that picks features (router, Kit, UI, store, form, i18n, testing, …) and wires them together. Pick a preset (`minimal`, `spa`, `ssr`, or `full`) interactively, or pass flags directly—see [CLI / create-mikata](https://blowerydev.github.io/mikata/tooling/create-mikata.md) for every preset and flag.

```bash
pnpm create mikata my-app
```

Install the dependencies and start the development server.

```bash
cd my-app
pnpm install
pnpm dev
```

### Add Mikata to an existing Vite project

If you already have a Vite project, install the umbrella package `mikata` and the Vite JSX plugin `@mikata/compiler`. Compiled JSX imports `@mikata/runtime` and `@mikata/reactivity` directly, so list those as dependencies too.

```json
{
  "dependencies": {
    "mikata": "^0.2.0",
    "@mikata/runtime": "^0.2.0",
    "@mikata/reactivity": "^0.2.0"
  },
  "devDependencies": {
    "@mikata/compiler": "^0.2.0",
    "vite": "^6.0.0"
  }
}
```

Add `mikata()` to your Vite plugins:

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';

export default defineConfig({
  plugins: [mikata()],
});
```

Preserve JSX for Vite and point TypeScript's JSX import source at `mikata`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "jsx": "preserve",
    "jsxImportSource": "mikata",
    "noEmit": true
  },
  "include": ["src"]
}
```

Finally, make sure your HTML has a mount node and loads your client entry:

```html
<div id="app"></div>
<script type="module" src="/src/main.tsx"></script>
```

### Package managers

The generated project works with pnpm, npm, yarn, or bun. The repo uses pnpm, so docs examples prefer pnpm unless a command is npm-specific, such as `npm create mikata@latest`.

### Troubleshooting

- If JSX types are missing, check that `jsx` is `preserve` and `jsxImportSource` is `mikata`.
- If JSX renders as plain objects or does not update, confirm that the Vite config includes `@mikata/compiler`.
- If the app starts on a blank page, verify the HTML mount id matches the element passed to `render`.

### Where next

- [Your first app](https://blowerydev.github.io/mikata/start/first-app.md) builds the first component in this setup.
- [CLI / create-mikata](https://blowerydev.github.io/mikata/tooling/create-mikata.md) covers every preset, feature flag, and non-interactive option.

---

## Your first app

A full todo list in one file. This is idiomatic Mikata - the component function runs once, signals drive updates, and `each()`/`show()` handle reactive lists and conditional branches without re-running the surrounding component.

### Create the app

Start from the minimal template, then replace the contents of `src/main.tsx` with the example below. It mounts itself, so you can delete `src/App.tsx`.

```bash
pnpm create mikata todo-demo --template minimal
cd todo-demo
pnpm install
pnpm dev
```

### Todo list

```tsx
import { signal, computed, render, show, each } from 'mikata';

function TodoList() {
  const [todos, setTodos] = signal<{ id: number; text: string; done: boolean }[]>([]);
  const [input, setInput] = signal('');
  const remaining = computed(() => todos().filter((t) => !t.done).length);

  const add = () => {
    if (!input().trim()) return;
    setTodos([...todos(), { id: Date.now(), text: input(), done: false }]);
    setInput('');
  };

  const toggle = (id: number) =>
    setTodos(todos().map((t) => (t.id === id ? { ...t, done: !t.done } : t)));

  return (
    <div>
      <input
        value={input()}
        onInput={(e) => setInput(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Enter' && add()}
      />
      <button onClick={add}>Add</button>

      <ul>
        {each(todos, (todo) => (
          <li
            style={{ textDecoration: todo.done ? 'line-through' : 'none' }}
            onClick={() => toggle(todo.id)}
          >
            {todo.text}
          </li>
        ))}
      </ul>

      {show(
        () => todos().length > 0,
        () => <p>{remaining()} remaining</p>
      )}
    </div>
  );
}

render(() => <TodoList />, document.getElementById('app')!);
```

### What's happening

- `signal` returns `[getter, setter]`. The getter is a function - call it to read, and Mikata tracks the read in the surrounding reactive context.
- `computed` is a derived signal. It re-runs only when a dependency it read changes.
- `each` renders a reactive list keyed by item reference. Adding a todo leaves the other rows alone. Toggling one gives it a new object, so only that row is created again. `show` mounts a branch while its condition holds.
- Event handlers receive native events, typed against the element they're bound to - `e.currentTarget.value` is typed for you.

### Where next

- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) explains signals, computed values, batching, and cleanup.
- [Control flow](https://blowerydev.github.io/mikata/core/control-flow.md) covers list and branch helpers in more depth.
- [Project structure](https://blowerydev.github.io/mikata/start/project-structure.md) maps the files generated by the scaffold.

---

## Project structure

A generated Mikata app starts as a small Vite project. Feature choices add focused files on top of that base instead of hiding the app behind a large framework directory.

### Minimal app

The minimal scaffold contains the Vite shell, TypeScript config, the Mikata compiler plugin, and a single mounted component.

```text
my-app/
  index.html
  package.json
  tsconfig.json
  vite.config.ts
  src/
    main.tsx
    App.tsx
```

| File | Purpose |
| --- | --- |
| `vite.config.ts` | Registers the Mikata JSX compiler. |
| `tsconfig.json` | Sets JSX types so TSX files understand Mikata elements. |
| `src/main.tsx` | Mounts the root component into the HTML entry. |
| `src/App.tsx` | Holds the starter UI and feature examples. |

### Client router app

Selecting `--router` keeps the app client-rendered and adds an explicit route table. `App.tsx` becomes the shell, while route components live in `src/pages`.

```text
my-app/
  src/
    main.tsx
    App.tsx
    router.tsx
    pages/
      Home.tsx
      About.tsx
```

### Kit SSR app

Selecting `--kit` changes the shape of the project. Kit apps use file-based routes, a client entry for hydration, a server entry for rendering, and optional API route modules under `src/routes/api`.

```text
my-app/
  index.html
  server.js
  src/
    entry-client.tsx
    entry-server.tsx
    mikata-env.d.ts
    routes/
      _layout.tsx
      index.tsx
      about.tsx
      404.tsx
      api/
        ping.ts
```

| Path | Role |
| --- | --- |
| `src/routes/_layout.tsx` | Wraps matched child routes and renders `routeOutlet()`. |
| `src/routes/index.tsx` | Defines the home page for `/`. |
| `src/routes/[id].tsx` | Creates a dynamic route segment when you add one. |
| `src/routes/api/*.ts` | Exports request handlers that run before page rendering. |
| `src/entry-server.tsx` | Calls `renderRoute` with the generated route manifest. |
| `server.js` | Serves the built client assets and dispatches SSR requests. |

### Feature files

Optional features add only the files they need. UI imports styles and wraps the app in `ThemeProvider`, form adds a `ContactForm`, i18n adds `src/i18n.ts`, testing adds `vitest.config.ts` and `src/App.test.tsx`, and Tailwind adds `src/index.css` plus PostCSS config.

Kit apps wire the same features into the route tree. Stylesheets are listed in the `css` option of `mikataKit()`, providers are set up in `src/routes/_layout.tsx`, examples appear on `src/routes/index.tsx`, and the sample test is `src/app.test.ts`, which renders the home page on the server.

### Where next

- [Your first app](https://blowerydev.github.io/mikata/start/first-app.md) explains the starter component model.
- [File routes](https://blowerydev.github.io/mikata/app/file-routes.md) covers Kit route discovery in depth.
- [Testing](https://blowerydev.github.io/mikata/tooling/testing.md) documents the generated Vitest setup.

---

## Choosing packages

> **Start with mikata, split later if needed:** Most apps can start with `mikata`. It re-exports the common runtime, reactivity, router, store, form, i18n, and icon helpers so you can build without memorizing package boundaries. Reach for focused `@mikata/*` packages when building a library or enforcing strict dependency boundaries.

### Use the umbrella package for apps

The generated app examples import from `mikata` because it keeps copy-paste examples simple and covers the most common app APIs.

```tsx
import {
  signal,
  render,
  show,
  each,
  createRouter,
  createQuery,
  createForm,
} from 'mikata';
```

### Use focused packages for boundaries

Focused imports make dependencies explicit. They are a better fit for packages, framework internals, or apps that want to keep optional features out of a particular bundle.

```tsx
import { signal, computed } from '@mikata/reactivity';
import { render, show, each } from '@mikata/runtime';
import { createRouter } from '@mikata/router';
import { Button } from '@mikata/ui';
```

### Decision matrix

| Need | Package | Scaffold flag |
| --- | --- | --- |
| Signals, computed values, effects, scopes | `mikata` or `@mikata/reactivity` | Included in every template |
| DOM rendering, JSX helpers, control flow, context | `mikata` or `@mikata/runtime` | Included in every template |
| Client-side routing without SSR | `mikata` or `@mikata/router` | `--router` |
| File routes, SSR, metadata, API routes | `@mikata/kit` | `--kit` |
| Design-system components and themes | `@mikata/ui` | `--ui` |
| SVG icons | `mikata` for `createIcon`, `@mikata/icons` for named icons | `--icons` |
| Query and mutation state | `mikata` or `@mikata/store` | `--store` |
| Storage-backed signals | `@mikata/persist` | `--persist` |
| Forms and validation | `mikata` or `@mikata/form` | `--form` |
| ICU messages and reactive locale | `mikata` or `@mikata/i18n` | `--i18n` |
| Vitest render helpers and events | `@mikata/testing` | `--testing` |
| Lint rules for Mikata code | `@mikata/eslint-plugin` | `--eslint` |

### Starter recommendations

- Choose `--template minimal` for learning signals and JSX without routing.
- Choose `--template spa` for a browser-rendered app with explicit routes and tests.
- Choose `--template ssr` for file routes, server rendering, and future deployment work.
- Add `--ui` when you want Mikata components instead of writing app styling from scratch.

### Where next

- [CLI / create-mikata](https://blowerydev.github.io/mikata/tooling/create-mikata.md) shows the exact scaffold commands and flags.
- [Package reference](https://blowerydev.github.io/mikata/packages/mikata.md) lists what the umbrella package exports.
- [UI overview](https://blowerydev.github.io/mikata/ui/overview.md) is the next stop if your project selected `--ui`.

---

## FAQ

Short answers to the questions people usually ask when they are deciding whether Mikata fits an app, a team, or an experiment.

### Does Mikata use a virtual DOM?

No. Mikata compiles JSX to DOM operations and wires reactive reads to the exact places that need updates. Component functions run once when mounted; signal writes update subscribed text nodes, attributes, event handlers, or control-flow regions without diffing a virtual tree.

### How do signals work?

A signal is a getter/setter pair. Calling the getter inside a computed value, effect, or JSX binding records the dependency. Calling the setter schedules the smallest affected work. Start with [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md), then read [Components & JSX](https://blowerydev.github.io/mikata/core/runtime.md) for how those reads map into rendered DOM.

### Can Mikata render on the server?

Yes. `@mikata/kit` supports SSR, prerendered static pages, and adapters for Node or edge-style runtimes. Use [SSR, SSG, adapters](https://blowerydev.github.io/mikata/app/ssr-ssg.md) for rendering modes and [Deployment](https://blowerydev.github.io/mikata/app/deployment.md) for host choices.

### How mature is the ecosystem?

Mikata is a small, repo-owned ecosystem rather than a broad third-party marketplace. The core packages cover rendering, routing, Kit, forms, persistence, i18n, UI components, testing, TypeScript, and linting. If you need a large plugin ecosystem today, check that your required integrations are easy to wrap before committing.

### Which browsers are supported?

The docs and starter templates target modern evergreen browsers. The compiler emits normal browser JavaScript and the docs build targets ESNext so route modules can use top-level `await` for build-time code highlighting. For older browser requirements, lower the Vite target and test the specific runtime APIs your app uses.

### How is Mikata different from React?

Both use JSX and components, but the update model is different. React re-runs component functions and reconciles new virtual output. Mikata runs component functions once, then signals update the DOM bindings that read them. The [framework comparison](https://blowerydev.github.io/mikata/core/framework-comparison.md) page gives a broader comparison with React, Solid, Svelte, Vue, and HTMX.

### What should I use for forms?

Use native inputs and `model` for very small forms. Use `@mikata/form` when you need validation, field state, submit lifecycle, or field arrays. In Kit apps, pair forms with actions for progressive enhancement and server-side mutation handling.

### How should I style an app?

You can use plain CSS, CSS modules through your Vite setup, or the component and token system in `@mikata/ui`. The UI package ships theme providers, document theme application, layout primitives, inputs, overlays, navigation, feedback, and data-display components.

### Is Mikata production ready?

Treat it like an intentionally small framework: good for teams that value fine-grained updates, compiled JSX, and a cohesive package stack, but still worth validating against your app's deployment target, accessibility needs, browser matrix, and integration list. The release path through these docs is designed to make those checks explicit.

### Where next

- [Why Mikata](https://blowerydev.github.io/mikata/start/why-mikata.md) covers tradeoffs and project fit.
- [Installation](https://blowerydev.github.io/mikata/start/install.md) gets a starter running.
- [Package reference](https://blowerydev.github.io/mikata/packages/mikata.md) lists the public packages and entry points.
