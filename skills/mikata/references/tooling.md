# Mikata — Tooling, Testing & DevTools

> create-mikata CLI, Vite compiler plugin, ESLint rules, @mikata/testing, TypeScript setup, and DevTools.

## CLI / create-mikata

`create-mikata` scaffolds a Vite-based Mikata project from composable template overlays. Use it for new apps, for checking the recommended file layout, or for generating a small reference project while learning a package.

### Quick start

The `spa` preset includes the router and test setup. The generated app prints the correct install and dev commands for the package manager you choose.

```bash
pnpm create mikata my-app --template spa
cd my-app
pnpm install
pnpm dev
```

### Presets

| Preset | Includes | Use for |
| --- | --- | --- |
| `minimal` | Compiler, runtime, reactivity, and a plain app entry. | Small experiments and library reproduction cases. |
| `spa` | `router` and `testing`. | Client-side apps without SSR. |
| `ssr` | `kit` and `testing`. | File-routed apps with SSR or prerendering. |
| `full` | Router, UI, icons, form, i18n, store, testing, and ESLint. | Feature-rich starters and demos. |

### Feature flags

Explicit flags are merged with the preset. A `--no-*` flag removes a preset feature. When `--kit` and `--router` are both selected, the scaffold keeps Kit and drops the manual router because Kit provides file-based routing.

| Flag | Adds |
| --- | --- |
| `--router` | A route table, Link navigation, and src/pages examples |
| `--kit` | @mikata/kit entries, src/routes, API route, and server.js |
| `--ui` | @mikata/ui, stylesheet import, and ThemeProvider |
| `--icons` | @mikata/icons examples |
| `--form` | A contact form built with createForm |
| `--i18n` | English and French messages and provider setup |
| `--store` | A createQuery example |
| `--persist` | @mikata/persist counter state |
| `--testing` | Vitest, jsdom, @mikata/testing, and a sample test |
| `--eslint` | ESLint 9 flat config and Mikata rules |
| `--tailwind` | Tailwind setup and stylesheet |

Router, form, i18n, and store examples import from `mikata`, so those flags do not add a separate dependency. With `--kit`, the same examples appear on `src/routes/index.tsx` and providers are set up in `src/routes/_layout.tsx`.

### Non-interactive scaffolds

Pass a project name, preset or feature flags, and `--yes` to skip prompts in scripts or smoke tests.

```shell
pnpm create mikata dashboard \
  --template full \
  --kit \
  --persist \
  --pm pnpm \
  --yes
```

### Generated project rules

- Project names must use lowercase letters, digits, and hyphens.
- The target directory must be empty except for ignored OS and Git files.
- Template dotfiles are stored with leading underscores and restored on write.
- Feature overlays merge dependencies, dev dependencies, and scripts into package.json.

### Where next

- [Installation](https://blowerydev.github.io/mikata/start/install.md) covers quick setup and adding Mikata to an existing Vite project.
- [Project structure](https://blowerydev.github.io/mikata/start/project-structure.md) explains the generated files.
- [create-mikata package reference](https://blowerydev.github.io/mikata/packages/create-mikata.md) lists the CLI surface.

---

## Vite compiler

`@mikata/compiler` is the Vite plugin that turns Mikata JSX into direct DOM operations. It preserves JSX from esbuild, runs the Mikata Babel transform, defines `__DEV__`, and injects component HMR boundaries in dev.

### Basic Vite setup

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';

export default defineConfig({
  plugins: [mikata()],
});
```

### With Kit

Put `mikata()` before `mikataKit()`. The compiler handles JSX; Kit handles route scanning, manifests, SSR entries, and optional prerendering.

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';
import { mikataKit } from '@mikata/kit';

export default defineConfig({
  plugins: [
    mikata(),
    mikataKit({
      prerender: true,
      css: '/src/styles.css',
    }),
  ],
});
```

### TypeScript setup

Keep JSX preserved so the compiler sees it. The scaffold uses `jsxImportSource: "mikata"` for umbrella-package apps and `@mikata/runtime` for focused Kit templates.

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

### Options

| Option | Default | Use |
| --- | --- | --- |
| `dev` | On unless Vite runs in `production` mode | Enables development diagnostics and sets `__DEV__`. |
| `hmr` | `true` in dev | Registers top-level component functions for hot replacement. |
| `generate` | `'dom'` | Output target: `'dom'` emits template-based DOM operations; `'ssr'` emits escaped HTML string concatenation for `@mikata/server` (disables HMR). |
| `serverImportSource` | `'@mikata/server'` | Module specifier for compiled SSR helpers when `generate: 'ssr'` is enabled. |

### Supported component shapes for HMR

HMR registration targets top-level components whose names start with an uppercase letter and are declared as function declarations or single function-valued variable declarations. Anonymous default exports still compile, but they are not hot-swapped as component boundaries.

### Debugging compiler issues

- Check that files use `.tsx` or `.jsx`.
- Check that `jsx` is set to `preserve`.
- Keep `mikata()` before plugins that expect transformed JSX.
- Use named top-level components when you want HMR to preserve state.

### Where next

- [Compiler concepts](https://blowerydev.github.io/mikata/core/compiler.md) explains the JSX output model.
- [@mikata/compiler reference](https://blowerydev.github.io/mikata/packages/compiler.md) lists package exports.
- [TypeScript](https://blowerydev.github.io/mikata/tooling/typescript.md) covers JSX typing.

---

## ESLint plugin

`@mikata/eslint-plugin` catches mistakes that TypeScript cannot see: setup APIs called from the wrong place, signals read without calling them, effects without cleanup, async components, list-wide selection subscriptions, and Kit route mistakes.

### Recommended config

Spread the shipped config into an entry that selects your files. The plugin does not set a parser, so TypeScript projects also need `typescript-eslint`, which the first two lines provide.

```js
import tseslint from 'typescript-eslint';
import mikata from '@mikata/eslint-plugin';

export default [
  { ignores: ['dist', 'node_modules'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    // Kit apps: use mikata.configs['recommended-kit'] instead.
    ...mikata.configs.recommended,
  },
];
```

These configs register the plugin as `@mikata`, so rule names look like `@mikata/rules-of-setup`. Every rule is an error except `prefer-selector-in-each`, which is a warning. `recommended-kit` adds the two Kit rules below.

### Choosing rules yourself

List the rules when you want your own severities. The scaffold's `--eslint` option generates this form. It registers the plugin as `mikata` and starts two rules as warnings, so the prefix and severities differ from the shipped configs.

```js
import tseslint from 'typescript-eslint';
import mikata from '@mikata/eslint-plugin';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { mikata },
    rules: {
      'mikata/no-async-component': 'error',
      'mikata/rules-of-setup': 'error',
      'mikata/no-destructured-props': 'warn',
      'mikata/require-effect-cleanup': 'warn',
      'mikata/no-signal-write-in-computed': 'error',
      'mikata/require-signal-call': 'error',
      'mikata/no-signal-assignment': 'error',
      'mikata/no-stale-signal-read-in-effect': 'error',
      'mikata/prefer-selector-in-each': 'warn',
    },
  },
);
```

### Legacy config

Projects still on `.eslintrc` can extend `legacy-recommended` or `legacy-recommended-kit`.

```json
{
  "parser": "@typescript-eslint/parser",
  "plugins": ["@mikata"],
  "extends": ["plugin:@mikata/legacy-recommended"]
}
```

### Kit route rules

If you list rules yourself, add this entry after the one above for file routes that use actions, loaders, API handlers, and redirects.

```js
const routeRules = {
  files: ['src/routes/**/*.{ts,tsx}'],
  rules: {
    'mikata/no-discarded-redirect': 'error',
    'mikata/no-api-route-default-export': 'error',
  },
}
```

### Core rules

| Rule | Catches |
| --- | --- |
| `rules-of-setup` | Lifecycle, context, and subscription APIs called outside component setup or a reactive scope. |
| `no-destructured-props` | Destructuring props in ways that lose live getter behavior. |
| `no-async-component` | Component functions declared async instead of using loaders, queries, or Suspense. |
| `require-effect-cleanup` | Event listeners, intervals, observers, and similar subscriptions without teardown. |
| `no-signal-write-in-computed` | Signal writes inside computed functions. |
| `require-signal-call` | Using signal functions as values where a signal read was intended. |
| `no-signal-assignment` | Assigning to signal variables instead of calling setters. |
| `no-stale-signal-read-in-effect` | Capturing signal values outside the effect that should track them. |
| `prefer-selector-in-each` | Comparing a shared signal to each() row keys instead of using createSelector(). |

### Kit-only rules

| Rule | Catches |
| --- | --- |
| `no-discarded-redirect` | Calling a redirect helper without returning or throwing its result. |
| `no-api-route-default-export` | Mixing a default route component export into API route modules. |

### Component library rule

`no-imperative-dom-in-ui` is not part of any config. It reports `document.createElement()` in component code, where creating nodes by hand breaks hydration. Turn it on for packages that ship components.

### Tuning severity

New projects can start with cleanup and prop-destructuring rules as warnings while migrating. Rules that can change runtime behavior, such as signal writes in computed functions, should stay errors.

### Where next

- [@mikata/eslint-plugin reference](https://blowerydev.github.io/mikata/packages/eslint-plugin.md) covers the package entry.
- [Runtime lifecycle](https://blowerydev.github.io/mikata/core/runtime.md) explains setup and cleanup.
- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) explains signal reads and effects.

---

## Testing

Mikata tests usually run in Vitest with jsdom. The `@mikata/testing` package wraps the runtime renderer with ergonomic query helpers, event helpers, and update flushing.

### Install

```shell
pnpm add -D vitest jsdom @mikata/testing
```

```json
{
  "scripts": {
    "test": "vitest",
    "test:run": "vitest run"
  }
}
```

### Basic component test

`renderComponent()` appends a new container to `document.body`, renders the component into it, and returns helpers for querying and cleanup.

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderComponent, fireEvent, waitFor } from '@mikata/testing';
import { Counter } from './Counter';

afterEach(cleanup);

describe('Counter', () => {
  it('increments after a click', async () => {
    const view = renderComponent(Counter, { initial: 0 });

    fireEvent.click(view.getByRole('button'));
    await waitFor(() => {
      expect(view.text()).toContain('1');
    });
  });
});
```

### Testing with providers

For router, theme, i18n, or other context providers, render a small test wrapper component and call the provider setup before returning children.

```tsx
import { renderComponent, flush } from '@mikata/testing';
import { provideRouter, createTestRouter } from '@mikata/router';
import { ThemeProvider } from '@mikata/ui';
import { App } from './App';
import { Home } from './pages/Home';

const router = createTestRouter([
  { path: '/', component: Home },
], '/');

const view = renderComponent(() => {
  provideRouter(router);
  return (
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
}, {});

flush();
view.dispose();
```

### Testing APIs

| API | Use |
| --- | --- |
| `renderComponent(Component, props?)` | Mounts a component and returns query helpers plus `dispose()`. |
| `renderContent(fn)` | Mounts arbitrary DOM-producing content. |
| `fireEvent.click/input/change/keyDown` | Dispatches browser-shaped events and updates input values before dispatch. |
| `cleanup()` | Disposes every mounted test container (call in `afterEach(cleanup)`). |
| `waitFor(assertion, options?)` | Repeatedly flushes and polls an assertion until it passes or times out. |
| `waitForUpdate()` | Runs `flushSync()`, then awaits one microtask. |
| `flush()` | Synchronously flushes pending reactive work. |

### Query helpers

The render result includes accessible queries (`getByRole()`, `queryByRole()`, `getByLabelText()`, `queryByLabelText()`, `getByTestId()`, `queryByTestId()`) alongside CSS/text helpers (`get()`, `query()`, `getAll()`, `findByText()`, `text()`, and `html()`). Throwing queries include the container HTML when nothing matches, which makes failed assertions easier to read.

### Common patterns

- Always call `dispose()` when a test creates long-lived effects.
- Use `waitForUpdate()` after events that schedule async work.
- Use `flush()` when you only need synchronous signal updates.
- Use `createTestRouter()` for memory-history router tests.

### Where next

- [@mikata/testing reference](https://blowerydev.github.io/mikata/packages/testing.md) lists the helpers.
- [@mikata/router reference](https://blowerydev.github.io/mikata/packages/router.md) includes router test helpers.
- [ESLint plugin](https://blowerydev.github.io/mikata/tooling/eslint.md) adds test-time guardrails for cleanup and signals.

---

## TypeScript

Mikata is authored in TypeScript and expects the compiler to preserve JSX for `@mikata/compiler`. Most typing issues come from JSX config, signal reads, or choosing the right package import surface.

### App tsconfig

This is the scaffold baseline for umbrella-package apps. Kit projects use `@mikata/runtime` as the import source and add `"types": ["vite/client"]`. The important parts are `moduleResolution: "bundler"`, `jsx: "preserve"`, and the JSX import source.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "jsx": "preserve",
    "jsxImportSource": "mikata",
    "noEmit": true
  },
  "include": ["src"]
}
```

### Focused runtime import source

If a project does not install the umbrella `mikata` package, point JSX types at `@mikata/runtime` instead.

```json
{
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "@mikata/runtime"
  }
}
```

### Signals and props

- Read signals by calling them: `count()`, not `count`.
- Keep props live by reading `props.value` inside reactive code.
- Use `ReadSignal<T>` when passing a read-only signal to helpers.
- Use setters for writes; do not reassign signal variables.

### Typed route state

Path params are usually typed at the call site. Search params can be described with `searchParam` helpers. Put the schema in the route's `search` field and pass its inferred type to `useSearchParams`. The type argument alone does not parse anything.

```tsx
import {
  defineRoutes,
  useParams,
  useSearchParams,
  searchParam,
  type InferSearchSchema,
} from '@mikata/router';

const search = {
  page: searchParam.number(1),
  tab: searchParam.string('overview'),
};

// Attach the schema to its route: that is what parses the query string.
export const routes = defineRoutes([
  { path: '/users/:id', component: UserPage, search },
]);

function UserPage() {
  const params = useParams<{ id: string }>();
  const [query] = useSearchParams<InferSearchSchema<typeof search>>();

  return <p>User {params().id}, page {query().page}</p>;
}
```

### Typed forms

Pass the values shape to `createForm` when you want field paths, submit handlers, and validation callbacks to share one model.

```ts
import { createForm } from '@mikata/form';

type SignupValues = {
  email: string;
  plan: 'free' | 'pro';
};

const form = createForm<SignupValues>({
  initialValues: { email: '', plan: 'free' },
});
```

### Package import choices

| Use | Import from |
| --- | --- |
| Application examples and common APIs | `mikata` |
| Library code with explicit dependencies | Focused packages such as `@mikata/reactivity` |
| Kit Vite plugin | `@mikata/kit` |
| Client entry mounting | `@mikata/kit/client` |
| Server route rendering | `@mikata/kit/server` |

### Common errors

| Symptom | Fix |
| --- | --- |
| JSX types are missing. | Set `jsxImportSource` to `mikata` or `@mikata/runtime`. |
| Vite/esbuild consumes JSX before Mikata. | Set `jsx` to `preserve` and use the compiler plugin. |
| DOM globals are missing. | Add `DOM` and `DOM.Iterable` to `lib`. |
| Vite globals are missing. | Add `vite/client` to `types`. |

### Where next

- [Vite compiler](https://blowerydev.github.io/mikata/tooling/compiler.md) covers the JSX transform.
- [Choosing packages](https://blowerydev.github.io/mikata/start/choosing-packages.md) explains umbrella and focused imports.
- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) explains signal types.

---

## DevTools

Development builds include a panel for signals, effects and components. It needs no extension or setup, and production builds leave it out.

### Open the panel

Press `Ctrl`+`Shift`+`M`, or `Cmd`+`Shift`+`M` on a Mac. If the browser uses the shortcut itself, run `__MIKATA_DEVTOOLS__.show()` in the console.

Drag the panel by its header, and resize it from its top left corner. It keeps its place and size when you reload.

### What each tab shows

#### Overview

How many signals, computed values, effects and components exist, and how many are dirty. Below that are the five effects whose last run took the longest, and the five values that changed most often.

#### Signals

Every signal and computed value, with its current value, the component that created it, how often and how long ago it changed, and how many subscribers it has.

#### Effects

Every effect, with the number of values it depends on, the time its last run took, and the time of all runs together. Most are render effects, which Mikata creates to update the page. Those that read no signals never run again, so they are not listed.

#### Components

The tree of mounted components. Point at one to highlight it on the page. Click it to scroll there and log its element to the console. A count like `2s · 5fx` is its signals, including computed values, and its effects. Components with the same name share one count. A dimmed component is not in the page right now.

#### Badges

| Badge | Meaning |
| --- | --- |
| `SIG` | A signal. |
| `CMP` | A computed value. |
| `FX` | An effect from effect(). |
| `RFX` | A render effect, which updates the page. |
| `dirty` | Out of date, and not run again yet. A computed value stays dirty until something reads it, so this is not a problem by itself. |

### Look into a signal or effect

Click a row in Signals or Effects to see more:

- **value** is the whole value, where the row has a short form.
- **sources** are what it depends on, and **subscribers** what depends on it. Click one to go to it.
- **created** is the code that created it. Click a line to open it in your editor.

The first lines under **created** are often inside Mikata, with your own code below them. The line numbers shown are those of the compiled code, but the link opens the original line. Links need the Mikata Vite plugin and its dev server. If the wrong editor opens, set the `LAUNCH_EDITOR` environment variable to the command of yours before you start the server.

### Filter, pause and pick

- The **filter** in Signals and Effects matches labels, component names and exact ids.
- **Pause** stops the refresh that runs twice a second. You can still change tabs, filter and open rows, which shows the values of that moment.
- **Pick** finds the component behind something on the page. Point to see its name, click to log it to the console, or press `Esc` to stop.

### Name your signals

Labels are shown in the panel and in warnings. Without one you only see an id, like `#12`. In `.tsx` and `.jsx` files, the [compiler](https://blowerydev.github.io/mikata/core/compiler.md) labels signals and computed values with the name of their variable. In other files, and for effects, pass the label as the last argument.

```ts
import { computed, effect, signal } from 'mikata';

// In a .tsx or .jsx file, these two are labelled "count" and "doubled".
const [count, setCount] = signal(0);
const doubled = computed(() => count() * 2);

// An effect has no name of its own, so give it one.
effect(() => console.log(doubled()), 'log doubled');
```

### Find out why an effect ran

1. Open the panel before you cause the run, and leave it running. It only notices changes while it is open and not paused.
2. Do what makes the effect run.
3. In Effects, filter by its label and click its row.
4. Click each of its sources. The one that changed last is the likely cause. If that is a computed value, look at its sources too.

The console can do the last step at once. Use the id from the row, and look for the highest `lastChangedAt`. It is 0 for what has not changed.

```js
console.table(__MIKATA_DEVTOOLS__.why(12), ['id', 'label', 'value', 'lastChangedAt']);
```

### Find a slow effect

1. Do what feels slow, then look at **Slowest effects** in Overview.
2. In Effects, filter by the label or component shown there. A high total with a short last run means the effect runs too often.
3. Click the row, then a line under **created**, to open its code.

Several changes between two refreshes count as one, so use the change counts to compare values, not as exact numbers.

### Use the console

```js
__MIKATA_DEVTOOLS__.stats();           // how many signals, computeds and effects exist
__MIKATA_DEVTOOLS__.search('count');   // nodes whose label contains "count"
__MIKATA_DEVTOOLS__.why(12);           // node 12 and everything it depends on
__MIKATA_DEVTOOLS__.subscribers(12);   // node 12 and everything that depends on it
__MIKATA_DEVTOOLS__.components();      // the component tree
__MIKATA_DEVTOOLS__.findComponent($0); // the component that owns the selected element
```

`list(kind)`, `inspect(id)` and `graph()` return nodes. A kind is `'signal'`, `'computed'`, `'effect'` or `'renderEffect'`. `show()`, `hide()` and `toggle()` control the panel.

### Error overlay

Uncaught errors and unhandled promise rejections appear over the page during development. Turn that off per app, or set `window.__MIKATA_ERROR_OVERLAY__ = false` before the app starts.

```tsx
import { hydrate, render } from 'mikata';

render(() => <App />, document.getElementById('root')!, { errorOverlay: false });

// The same option exists for hydrate().
hydrate(() => <App />, document.getElementById('root')!, { errorOverlay: false });
```

### Leak warnings

If an effect adds an event listener or timer and does not remove it, the console reports a possible subscription leak. Return a cleanup function, call `onCleanup()`, or use [useEventListener, useInterval or useTimeout](https://blowerydev.github.io/mikata/core/props-lifecycle.md), which clean up for you. Listeners on elements that the effect creates do not count, as they go away together.

### For integrations

`render()` and `hydrate()` install everything above. A tool that renders without them can call `installDevTools()`, `installErrorOverlay()`, `uninstallErrorOverlay()` and `reportOverlayError(title, error)`.

### Where next

- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) explains what the graph shows.
- [ESLint plugin](https://blowerydev.github.io/mikata/tooling/eslint.md) catches common reactivity mistakes in the editor.
