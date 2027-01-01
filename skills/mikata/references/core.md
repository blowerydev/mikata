# Mikata — Core Concepts & Client Router

> Signals, reactivity, components, JSX compiler, control flow, context, model binding, boundaries, lifecycle, and @mikata/router.

## Reactivity

`@mikata/reactivity` is the signal runtime the rest of the framework is built on. There are three primitives: signals, computeds, and effects.

### Signals

A signal holds a value and tracks every read. Call the getter to read; call the setter to write. Pass an optional label or `{ label, equals }` options object (use `equals: false` to notify on every write, or a custom comparator). When storing a function value in a signal, pass an updater `setFn(() => nextFn)`.

```tsx
import { signal } from '@mikata/reactivity';

const [count, setCount] = signal(0);

count();          // 0
setCount(1);
count();          // 1
setCount((n) => n + 1);
count();          // 2
```

### Computed

`computed` returns a read-only getter whose value is derived from other signals. It only re-runs when a read dependency changes, supports optional `{ label, equals }`, and automatically unlinks from upstream signals when unobserved so component-local computeds never leak memory.

```tsx
import { signal, computed } from '@mikata/reactivity';

const [items, setItems] = signal<number[]>([1, 2, 3]);
const total = computed(() => items().reduce((a, b) => a + b, 0));

total();          // 6
setItems([1, 2, 3, 4]);
total();          // 10
```

### Effects

Effects run side effects when their tracked signals change. They run once on creation, then again whenever a dependency fires.

```tsx
import { signal, effect } from '@mikata/reactivity';

const [name, setName] = signal('world');

effect(() => {
  console.log('hello,', name());
});

// logs: hello, world

setName('mikata');
// logs: hello, mikata
```

### Direct subscriptions

`subscribe(source, fn)` is a lightweight observer for a signal or computed getter. It calls the callback immediately, calls it again synchronously each time the value changes (glitch-free across computed diamonds, even inside `batch()`), and returns an unsubscribe function. Use `effect()` when the callback needs dynamic dependency tracking, cleanup, or component scope disposal.

```tsx
import { signal, subscribe } from '@mikata/reactivity';

const [count, setCount] = signal(0);

const stop = subscribe(count, (value) => {
  console.log(value);
});

setCount(1);
stop();
```

### Batching

Multiple writes inside `batch()` collapse into a single notification, so effects run once with the final state. The effects run synchronously when the outermost batch ends, and `batch()` returns the callback's return value.

```tsx
import { signal, effect, batch } from '@mikata/reactivity';

const [a, setA] = signal(1);
const [b, setB] = signal(2);

effect(() => console.log(a() + b()));
// logs: 3

batch(() => {
  setA(10);
  setB(20);
});
// logs once: 30 - not twice
```

### Cleanup, scopes, and error handling

Components and control-flow branches create reactive scopes. Effects created inside a scope are disposed with it. An effect may return a cleanup function, and `onCleanup()` registers teardown on the current scope. Use `createRoot((dispose) => value)` to create a detached scope and return a value directly, and `onError((err) =>...)` to attach chained scope error handlers.

```tsx
import { createScope, effect, onCleanup } from '@mikata/reactivity';

// Components create a scope for you. Outside one, make your own.
const scope = createScope(() => {
  effect(() => {
    const controller = new AbortController();
    void fetch('/api/search?q=' + query(), { signal: controller.signal });

    // Runs before the next run and when the scope is disposed.
    return () => controller.abort();
  });

  onCleanup(() => console.log('scope disposed'));
});

scope.dispose();
```

### Selectors

`createSelector()` is for equality checks shared across many rows, tabs, or links. It avoids re-running every subscriber when only the old and new selected keys changed.

```tsx
import { signal, createSelector } from '@mikata/reactivity';

const [activeId, setActiveId] = signal('home');
const isActive = createSelector(activeId);

// A row that reads isActive(id) only re-runs when it enters or leaves
// the selected state, not every time activeId changes.
<a class={{ active: isActive(item.id) }}>{item.label}</a>;
```

### Reactive objects

`reactive()` creates a deep proxy for object and array state. Property reads are tracked, nested objects are wrapped lazily, and array mutators notify the affected keys and iteration consumers.

Only plain objects and arrays are wrapped. A `Date`, `Map`, `Set`, `File`, DOM element or class instance inside is returned as it is, so its own methods work, but changes within it are not tracked. Replace it to trigger updates: `state.tags = new Set([...state.tags, tag])`. The same goes for objects in a frozen object.

```tsx
import { reactive, effect, toRaw } from '@mikata/reactivity';

const state = reactive({ user: { name: 'Ada' }, items: ['docs'] });

effect(() => {
  console.log(state.user.name, state.items.length);
});

state.user.name = 'Grace';
state.items.push('api');

const plain = toRaw(state);
```

### Utilities and caveats

> **Keep computed() pure:** Never write to signals or reactive objects inside a `computed()`. Use `effect()` for side effects and `untrack()` when you need to read a value without subscribing to it.

- Use `untrack()` when an effect or computed needs to read a value without subscribing to it.
- Use `on(source, fn)` for an effect body that should react to one explicit source.
- Use `flushSync()` in tests when you need scheduled reactive work to finish before assertions.

### Where next

- [Components & JSX](https://blowerydev.github.io/mikata/core/runtime.md) shows how JSX turns signal reads into DOM updates.
- [Stores](https://blowerydev.github.io/mikata/state/stores.md) covers larger app state patterns.

---

## Components & JSX

### Components run once

This is the single most important thing to internalize: a Mikata component function runs **once**, on mount. Re-running the component on update - the cornerstone of React-style frameworks - is not how Mikata works. Updates happen at the signal level; the JSX sets up reactive bindings once and they drive the DOM from there.

```tsx
function Counter() {
  const [count, setCount] = signal(0);

  // This console.log runs EXACTLY ONCE, when the component mounts.
  console.log('Counter setup');

  return <button onClick={() => setCount(count() + 1)}>{count()}</button>;
}
```

This means effects, event handlers, and derived values defined inside the component close over stable references - no stale closures, no dependency arrays.

### Lifecycle and refs

Components receive a reactive scope. Effects and cleanups created during setup are tied to that scope. Use `onMount()` for browser DOM work after insertion, `onCleanup()` for teardown, and `createRef()` for DOM references.

```tsx
import { createRef, onMount, onCleanup } from 'mikata';

function SearchBox() {
  const input = createRef<HTMLInputElement>();

  onMount(() => input.current?.focus());
  onCleanup(() => console.log('SearchBox disposed'));

  return <input ref={input} placeholder="Search" />;
}
```

### Props, events, and fragments

Props are plain readonly objects. Event handlers receive native DOM events, so `event.currentTarget` is the element you attached the handler to. Fragments group sibling nodes without adding a wrapper.

```tsx
function Badge(props: { label: string; tone?: 'info' | 'danger' }) {
  return <span class={['badge', props.tone ?? 'info']}>{props.label}</span>;
}

<>
  <Badge label="New" tone="info" />
  <Badge label="A" />
  <Badge label="B" />
</>
```

### Control flow

Use `show()` for conditional branches and `each()` for lists. They keep the surrounding tree stable and only rebuild the affected subtree when their input signal changes.

```tsx
import { show, each } from '@mikata/runtime';

function UserList({ users }: { users: () => User[] }) {
  return (
    <div>
      {show(
        () => users().length === 0,
        () => <p>No users</p>,
        () => (
          <ul>
            {each(users, (user) => <li>{user.name}</li>)}
          </ul>
        )
      )}
    </div>
  );
}
```

### No virtual DOM

`@mikata/compiler` transforms JSX into template strings, cached DOM nodes, and targeted `renderEffect` bindings for any reactive expression. The generated code looks roughly like this:

```tsx
<div class="card">{user().name}</div>

// ... compiled to roughly ...

const _el = _template('<div class="card"></div>');
const _node = _el.firstChild;
renderEffect(() => { _node.textContent = user().name; });
```

The result: no reconciler, no component re-execution, no diffing. Updates touch the one node that actually changed.

### JSX constraints

- Use `class` instead of `className`.
- Use native event names such as `onClick` and `onInput`.
- Put changing reads in JSX, effects, computed values, or control-flow callbacks.
- Return a DOM node or fragment from every component.

### Where next

- [JSX & compiler](https://blowerydev.github.io/mikata/core/compiler.md) explains how JSX is transformed.
- [Rendering & hydration](https://blowerydev.github.io/mikata/core/rendering.md) covers mounting and SSR handoff.

---

## JSX & compiler

Mikata JSX is compiled by `@mikata/compiler` before the browser sees it. Static markup becomes cached DOM templates. Dynamic expressions become small reactive bindings that update the exact node, attribute, or event listener that needs work.

> **Looking for Vite or TypeScript configuration?:** Plugin setup, `tsconfig.json` options, HMR boundaries, and troubleshooting live in [Vite compiler](https://blowerydev.github.io/mikata/tooling/compiler.md).

### Output model

The compiler does not emit virtual DOM calls. Native elements compile to templates, components compile to component factories, and reactive expressions are wrapped in `renderEffect`.

```tsx
<button class="counter" onClick={() => setCount(count() + 1)}>
  {count()}
</button>

// Compiles conceptually to:
const _tmpl = _template('<button class="counter"></button>');
const _el = _tmpl.cloneNode(true);
_delegate(_el, 'click', () => setCount(count() + 1));
renderEffect(() => _el.textContent = count());
```

### Supported JSX shape

- Lowercase tags create DOM elements.
- Uppercase tags call components.
- Fragments compile to document fragments.
- Event props such as `onClick` attach native listeners.
- `class` accepts strings, arrays, and object maps. `style` accepts strings or objects.
- SVG attributes work under their own names and in camel case: `stroke-width` or `strokeWidth`.
- Spread props are supported and stay reactive through getters.

### Attributes

When an element gets the same attribute more than once, the last one in the source wins, as it does for the props of a component. This also holds when a spread changes later. If the spread no longer has an attribute, the one before it counts again.

```tsx
// `class` is always "field". `rest` can replace the placeholder.
<input placeholder="Search" {...rest} class="field" />
```

`class` and `style` are replaced as a whole, not merged. Event handlers and refs do not replace each other: all of them run.

`undefined` and `null` leave an attribute out, and empty the `value` of an input. What a boolean does depends on the attribute:

- `aria-*` attributes get the text `"true"` or `"false"`, as ARIA requires. Select them with `[aria-pressed="true"]`. `draggable`, `spellcheck`, and `contenteditable` get them too.
- `data-*` attributes are present for `true` and absent for `false`. Select them with `[data-active]`.
- HTML attributes such as `disabled` and `hidden` are also present or absent.

### Limitations

- Namespaced JSX names are not supported.
- `<a>`, `<title>`, `<style>`, and `<script>` exist in both HTML and SVG. The compiler makes them SVG when an `<svg>` or an SVG shape in the same component shows that they are. Otherwise, for example in a link component that only renders `props.children`, add `xmlns="http://www.w3.org/2000/svg"`.
- Component functions should return one DOM node or fragment.
- Component bodies are setup code; put changing reads in JSX or effects.
- Compiler output is an implementation detail, not a public API.

### Where next

- [Components & JSX](https://blowerydev.github.io/mikata/core/runtime.md) covers runtime semantics.
- [Vite compiler](https://blowerydev.github.io/mikata/tooling/compiler.md) covers Vite plugin options, TypeScript settings, and HMR.

---

## Rendering & hydration

`render()` mounts a fresh client tree. `hydrate()` adopts server-rendered DOM and wires events and reactive bindings onto the nodes that are already on the page.

### Client rendering

`render()` clears the target container, creates a root scope, appends the returned DOM node, and returns a dispose function that tears down effects and clears the container.

```tsx
import { render } from 'mikata';
import { App } from './App';

const dispose = render(() => <App />, document.getElementById('app')!);

// Later, if you need to unmount manually:
dispose();
```

### Hydration

`hydrate()` does not clear the container. It starts an adoption cursor over the existing DOM, then the compiled JSX asks for the next node as it rebuilds the component tree. Event listeners and effects attach to the adopted nodes.

```tsx
import { hydrate } from 'mikata';
import { App } from './App';

const dispose = await hydrate(
  () => <App />,
  document.getElementById('root')!,
  { defer: 'css' }
);
```

### Deferred hydration

Pass `defer` when the client should wait before walking the SSR DOM. `'css'` waits for stylesheets, `'load'` waits for the window load event, and `'idle'` waits for idle time. You can also provide a custom readiness function.

### Client and server boundaries

- Use `render()` for purely client-rendered Vite apps.
- Use `hydrate()` only when the container already contains matching SSR output.
- Browser-only work belongs in `onMount()`, which is skipped during SSR.
- Keep server and client trees structurally identical for hydrated routes.

### Where next

- [Kit overview](https://blowerydev.github.io/mikata/routing/kit.md) shows how Kit wraps server rendering and hydration.
- [SSR, SSG, adapters](https://blowerydev.github.io/mikata/app/ssr-ssg.md) covers deploy modes and cache behavior.

---

## Control flow

Mikata uses functions for reactive control flow. They return DOM nodes, own their own scopes, and dispose effects inside removed branches or rows automatically.

### Conditional branches

`show()` renders the main branch when the condition is truthy and an optional fallback otherwise. The truthy value is passed to the render callback for type narrowing.

A branch stays mounted while the condition keeps selecting it: a boolean condition going from `true` to `true` does not rebuild anything. The main branch remounts only when the truthy value itself changes (by `Object.is`), since that value is what the render callback received. Signals read while a branch is being built are not tracked by `show()`.

```tsx
import { show } from 'mikata';

{show(
  () => user(),
  (user) => <Profile user={user} />,
  () => <LoginPrompt />
)}
```

To keep the branch when the value changes, and with it focus, scroll position and typed text, pass `{ reactive: true }`. The render callback then receives a signal, and the branch is rebuilt only when the value turns falsy and truthy again.

```tsx
{show(
  () => user(),
  (user) => <input value={user().name} />,
  () => <LoginPrompt />,
  { reactive: true }
)}
```

Branches may return fragments: a multi-root branch is wrapped in a layout-invisible `<mkt-slot>` element (`display: contents`) so it can be swapped as one node. Where an extra element would hide the content, such as in `<select>`, `<picture>`, `<details>` and SVG, there is no wrapper.

Pass `{ keepAlive: true }` (as the 3rd argument when no fallback is needed, or 4th with a fallback) when you want visited branches to stay mounted and toggle visibility instead of remounting.

The compiler automatically applies the static branch path for plain native JSX branches it can prove are static. Pass `{ static: true }` manually only for hot runtime helper branches that return plain static DOM with no components, effects, or cleanup. Static branches still remount on each swap, but skip branch cleanup scopes.

```tsx
import { show } from 'mikata';

{show(
  () => expanded(),
  () => <strong>Expanded content</strong>,
  () => <em>Collapsed content</em>,
  { static: true }
)}
```

### Lists

`each()` reconciles a reactive list. Options can be the third argument when there is no fallback.

```tsx
import { each, signal } from 'mikata';

const [todos, setTodos] = signal([{ id: 1, text: 'Write docs' }]);

<ul>
  {each(
    todos,
    (todo, index) => <li>{index() + 1}. {todo().text}</li>,
    () => <li>No todos yet</li>,
    { key: (todo) => todo.id, reactive: true }
  )}
</ul>
```

**Choosing a key.** By default rows are keyed by item reference: a row is recreated exactly when its item reference changes. With selective immutable updates (only the changed item gets a new object) this is minimal, and content changes propagate by recreating the changed row. But if every update rebuilds every item (a fresh API response, a deep clone), every row is recreated - pass `options.key` (which receives `(item, index)`) so rows survive.

**Keyed rows and item updates.** By default, when a key matches, the existing row is reused and keeps the item it first rendered with. That is enough for items from `createStore()` or `reactive()`, which are changed in place: `{todo.text}` follows them. Destructuring the item in the callback reads it only once, so `({ text }) =>` does not. When a new object arrives for the same key instead, pass `{ key, reactive: true }`. The row then receives a reactive `item()` getter that updates it in place.

The second argument receives an index signal. Call `index()` inside JSX when the visible row number should update after moves.

Pass `{ static: true }` for lists that are mounted once and never reconciled. Static lists keep row cleanup scopes, but they do not subscribe to the list source or update when it changes.

```tsx
import { each } from 'mikata';

<ul>
  {each(
    () => ['Overview', 'Billing', 'Team'],
    (item) => <li>{item}</li>,
    { static: true }
  )}
</ul>
```

### Switches and dynamic components

`switchMatch()` swaps one named case at a time. `Dynamic` is for component identity changes where the current component comes from state.

```tsx
import { signal, switchMatch, Dynamic } from 'mikata';

const [status, setStatus] = signal<'idle' | 'loading' | 'error' | 'success'>('idle');

{switchMatch(
  status,
  {
    loading: () => <Spinner />,
    error: () => <ErrorMessage />,
    success: () => <Results />,
    default: () => <Idle />,
  }
)}

<Dynamic component={currentPanel()} title="Settings" />
```

### Cleanup behavior

- Changing a `show()` branch disposes the old branch scope.
- Removing an `each()` row disposes effects created by that row.
- Changing a `switchMatch()` case disposes the old case.
- `Dynamic` disposes the previous component scope when the component function changes.

### Where next

- [Context](https://blowerydev.github.io/mikata/core/context.md) explains how provided values flow through dynamic subtrees.
- [Rendering & hydration](https://blowerydev.github.io/mikata/core/rendering.md) covers the DOM handoff for SSR output.

---

## Context

Context passes values through the component tree without threading props through every layer. Providers store values on the current reactive scope, and injectors walk parent scopes until they find the nearest value.

### Create and provide

```tsx
import { createContext, provide, inject } from 'mikata';

const ThemeContext = createContext<'light' | 'dark'>('light');

function ThemeProvider(props: { children: Node }) {
  provide(ThemeContext, 'dark');
  return <section data-theme="dark">{props.children}</section>;
}

function Toolbar() {
  const theme = inject(ThemeContext);
  return <p>Current theme: {theme}</p>;
}
```

`provide()` must run inside a component or reactive scope. `inject()` returns the nearest provided value, an optional call-site fallback `inject(ctx, fallback)`, or the default passed to `createContext()` (including an explicit `createContext<User | undefined>(undefined)`).

### Reactive values

Context stores the value you provide. If consumers need live updates, provide a signal getter, store, or other reactive object instead of a snapshot.

```tsx
import { createContext, provide, inject, signal } from 'mikata';

type Theme = 'light' | 'dark';
const ThemeContext = createContext<() => Theme>(() => 'light');

function ThemeProvider(props: { children: Node }) {
  const [theme, setTheme] = signal<Theme>('dark');
  // Provide the getter. provide(ThemeContext, theme()) would freeze
  // consumers on the first value.
  provide(ThemeContext, theme);

  return (
    <section data-theme={theme()}>
      <button onClick={() => setTheme(theme() === 'dark' ? 'light' : 'dark')}>
        Toggle
      </button>
      {props.children}
    </section>
  );
}

function Toolbar() {
  const theme = inject(ThemeContext);
  return <p>Current theme: {theme()}</p>;
}
```

### Nesting and cleanup

- Nested providers override outer providers for their descendants.
- When a provider component unmounts, its scope and context map are disposed.
- Dynamic subtrees from `show`, `each`, and routes keep their owner scope.
- Injecting a context without a provider or default throws an error.

### Where next

- [Control flow](https://blowerydev.github.io/mikata/core/control-flow.md) covers the dynamic subtrees that preserve context ownership.
- [Sessions](https://blowerydev.github.io/mikata/app/sessions.md) covers signed cookies for server-side sign-in state.

---

## Forms & model binding

Mikata inputs can be controlled manually with native events, or bound to signals with `model()`. The helper returns the right `value`/`checked` and event props for common form controls.

### Use model for simple fields

```tsx
import { signal, model } from 'mikata';

function ProfileForm() {
  const [name, setName] = signal('');
  const [age, setAge] = signal(0);
  const [subscribed, setSubscribed] = signal(false);

  return (
    <form>
      <input {...model(name, setName)} />
      <input type="number" {...model(age, setAge, 'number')} />
      <input type="checkbox" {...model(subscribed, setSubscribed, 'checkbox')} />
    </form>
  );
}
```

Text and textarea bindings write on `input`. Checkboxes, radios, and selects write on `change`. Number inputs read `valueAsNumber` and coerce `NaN` to `0`.

A select keeps its value when its options load or change later, unless the user chose another one. With `multiple`, its `value` and `defaultValue` take an array.

### Manual control is always available

`model()` is only a convenience. Use explicit attributes and handlers when you need custom parsing, validation timing, or browser behavior.

```tsx
import { signal, model } from 'mikata';

const [name, setName] = signal('');
const [plan, setPlan] = signal('free');
const [color, setColor] = signal('red');

<>
  <input
    value={name()}
    onInput={(event) => setName(event.currentTarget.value)}
  />

  <select {...model(plan, setPlan, 'select')}>
    <option value="free">Free</option>
    <option value="team">Team</option>
  </select>

  {/* A radio needs its own value as the fourth argument. */}
  <input type="radio" name="color" {...model(color, setColor, 'radio', 'red')} />
  <input type="radio" name="color" {...model(color, setColor, 'radio', 'blue')} />
</>
```

### Forms package relationship

Use `model()` for direct signal-to-input bindings. Use `@mikata/form` when you need field errors, validation resolvers, submit handling, touched state, or nested form values.

### UI components

UI inputs expose controlled props and form helper props. The same rule applies: either spread a binding/helper when it matches the component, or wire the value and event explicitly.

### Where next

- [Inputs](https://blowerydev.github.io/mikata/ui/inputs.md) covers component-specific input props.
- [Forms and validation](https://blowerydev.github.io/mikata/state/forms.md) covers field errors, schema resolvers, field arrays, and submit handling.

---

## Client router

`@mikata/router` matches URLs to components in the browser. Use it directly in a client-only app. Mikata Kit builds the route table from files and creates the router for you, but links, hooks, search params and guards work the same way in both.

### Define routes

Child paths are relative to their parent. A parent component renders the matched child wherever it calls `routeOutlet()`. Paths support `:params` and a trailing `*`.

```tsx
import { render } from 'mikata';
import { createRouter, defineRoutes, Link, provideRouter, routeOutlet } from '@mikata/router';

const routes = defineRoutes([
  { path: '/', component: () => <h1>Home</h1> },
  {
    path: '/users',
    component: UsersLayout,
    children: [
      { path: '/', component: UserList },
      { path: '/:id', lazy: () => import('./UserPage') },
    ],
  },
]);

const router = createRouter({
  routes,
  notFound: () => <h1>Not found</h1>,
});

function App() {
  provideRouter(router);
  return (
    <>
      <nav>
        <Link to="/" activeClass="" exactActiveClass="active">Home</Link>
        <Link to="/users" preload="hover">Users</Link>
      </nav>
      <main>{routeOutlet()}</main>
    </>
  );
}

function UsersLayout() {
  return (
    <section>
      <h1>Users</h1>
      {routeOutlet()}
    </section>
  );
}

render(() => <App />, document.getElementById('root')!);
```

### Links

`Link` renders an `<a>` and leaves modified clicks, downloads, other targets and external URLs to the browser.

| Prop | What it does |
| --- | --- |
| `to` | A path, or an object with `path`, `params`, `search` and `hash` |
| `replace` | Replaces the current history entry |
| `activeClass` | Added on the target path and every path below it. Defaults to `active` |
| `exactActiveClass` | Added only on the target path itself |
| `preload` | `true` or `"hover"` loads a lazy page on hover or focus; `"visible"` loads it when the link scrolls into view |

The exact match also gets `aria-current="page"`. String attributes and `onX` handlers are passed to the element; object styles are not, so write `style` as a string. Links with an unsafe scheme such as `javascript:` are disabled.

### Navigate from code

```tsx
import { useRouter } from '@mikata/router';

function SaveButton(props: { id: string }) {
  const router = useRouter();

  async function save() {
    await saveUser(props.id);
    await router.navigate({ path: '/users/:id', params: { id: props.id }, hash: 'saved' });
  }

  return (
    <>
      <button onClick={save}>Save</button>
      <button onClick={() => router.back()}>Cancel</button>
    </>
  );
}
```

`navigate()` accepts the same targets as `Link`, plus `replace`, `state` and `scroll` options, and resolves to `{ status: 'committed' | 'blocked' | 'aborted' | 'redirected' }`. The router also has `back()`, `forward()`, `go(delta)`, `preload(to)`, and `resolve(to)`, which returns the final `href` without navigating. All `<Link>` props (`to`, `class`, `activeClass`, and forwarded attributes) update reactively when signal-backed.

### Read the current route

Hooks return signals, so call them where you use the value. The router itself exposes `path`, `params`, `hash`, `route` and `location`.

```tsx
import { useMatch, useParams, useRoute } from '@mikata/router';

function UserPage() {
  const params = useParams<'/users/:id'>();
  const inUsers = useMatch('/users'); // true for /users and everything below it
  const route = useRoute(); // the match that rendered this component

  return (
    <p data-section={inUsers() ? 'users' : 'other'} data-route={route()?.route.fullPath}>
      User {params().id}
    </p>
  );
}
```

### Typed search params

Put a schema on the route that uses the params. The schema of the innermost matched route is the one that applies. Missing or invalid values fall back to the default, and defaults are left out of the URL. Builders are `string`, `number`, `boolean`, `enum` and `json`.

```tsx
import { defineRoutes, searchParam, useSearchParams } from '@mikata/router';
import type { InferSearchSchema } from '@mikata/router';

const listSearch = {
  q: searchParam.string(),
  page: searchParam.number(1),
  sort: searchParam.enum(['name', 'date'], 'name'),
};

const routes = defineRoutes([
  { path: '/products', component: Products, search: listSearch },
]);

function Products() {
  const [search, setSearch] = useSearchParams<InferSearchSchema<typeof listSearch>>();

  return (
    <>
      <input
        value={search().q}
        onInput={(event) => setSearch({ q: event.currentTarget.value, page: 1 })}
      />
      <button onClick={() => setSearch({ page: search().page + 1 })}>Next page</button>
    </>
  );
}
```

The setter replaces the current history entry by default (pass `{ replace: false }` as a second argument to push a new history entry instead) and does not run guards. An object is merged into the current params; the result of an updater function replaces them. Only keys in the schema are written.

### Guards

Return nothing or `true` to allow, `false` to block, or a path or target to redirect. Global guards run first, then route guards from parent to child, then guards registered with `useGuard()`. The third argument aborts when a newer navigation starts.

```tsx
import { createRouter, useGuard } from '@mikata/router';

const router = createRouter({
  routes: [
    { path: '/login', component: LoginPage },
    { path: '/account', component: AccountPage, meta: { requiresAuth: true } },
  ],
  beforeNavigate: async (to, from, signal) => {
    if (!to.meta.requiresAuth) return;
    const response = await fetch('/api/me', { signal });
    if (!response.ok) return { path: '/login', search: { next: to.path } };
  },
  afterNavigate: (to) => trackPageView(to.path),
});

function EditForm() {
  // Removed when the component is disposed.
  useGuard(() => isDirty() ? window.confirm('Discard your changes?') : true);
  return <form>{/* fields */}</form>;
}
```

> **Guards run on initial load and client navigations:** Guards run for the initial URL on startup (opt out with `runInitialGuards: false`), for programmatic `navigate()` calls, and for the browser's back and forward buttons (a blocked move is undone). Because client guards still run in the browser, enforce authorization on the server as well. `afterNavigate` is skipped for the first route and for search param updates.

### Loading and errors

`prepare` runs after a page's module is imported and before the page renders. While a lazy module or `prepare` is pending, `router.pending()` is true and `lazyFallback` is shown. A failure goes to `errorFallback` and `router.navigationError()`; `router.retry()` tries again. `router.isNavigating()` covers a navigation that is still waiting on guards.

```tsx
import { createRouter } from '@mikata/router';

const router = createRouter({
  routes: appRoutes,
  lazyFallback: () => <p>Loading...</p>,
  errorFallback: (error, retry) => (
    <p>
      {error.message} <button onClick={retry}>Try again</button>
    </p>
  ),
  prepare: async ({ route, signal }) => {
    await loadPageData(route.path, signal);
  },
});

await router.whenReady();
```

### History, base path and scrolling

- `history` is `'browser'` (default), `'hash'`, `'memory'` or your own adapter.
- `base` is the path the app is served under, such as `/docs`. Routes and links are written without it.
- `scrollBehavior` is `'auto'`, `'smooth'`, `false`, or an object whose `selectors` name nested scroll containers to restore.
- `router.dispose()` removes the router's listeners.

For tooling, the package also exports the path helpers it uses: `joinPaths`, `fillParams`, `normalizeBase`, `stripBase`, `compilePattern` and `execPattern`, and the history factories `createBrowserHistory`, `createHashHistory` and `createMemoryHistory`. Use `createTestRouter` in tests.

### Where next

- [Mikata Kit](https://blowerydev.github.io/mikata/routing/kit.md) adds file routes, loaders and server rendering.
- [Boundaries and transitions](https://blowerydev.github.io/mikata/core/boundaries.md) covers lazy components and error handling inside a page.
- [@mikata/router](https://blowerydev.github.io/mikata/packages/router.md) lists every export.

---

## Boundaries & transitions

These helpers decide what to show while part of a page is loading, has failed, is entering or is leaving.

### Catch errors

```tsx
import { ErrorBoundary } from 'mikata';

<ErrorBoundary
  fallback={(error, reset) => (
    <p role="alert">
      {error.message} <button onClick={reset}>Try again</button>
    </p>
  )}
>
  <Chart />
</ErrorBoundary>
```

`ErrorBoundary` catches errors thrown while its children are set up and, later, by effects they own. `reset()` builds the children again. For custom boundaries or telemetry, use `onError((err) =>...)` inside a component scope. Errors in event handlers and in promises you start yourself do not reach it, so catch those where they happen.

### Load components on demand

```tsx
import { lazy } from 'mikata';

const Editor = lazy(() => import('./Editor'), {
  fallback: () => <p>Loading editor...</p>,
  error: (error, retry) => (
    <p>
      {error.message} <button onClick={retry}>Retry</button>
    </p>
  ),
});

function Page() {
  return (
    <>
      <button onMouseEnter={() => Editor.preload()}>Edit</button>
      <Editor />
    </>
  );
}
```

The module needs a default export. `preload()` starts the import early. For whole pages, use `lazy` on the [route](https://blowerydev.github.io/mikata/routing/router.md) instead.

### Wait for queries

```tsx
import { Suspense } from 'mikata';
import { createQuery } from '@mikata/store';

function Profile() {
  const user = createQuery({
    key: () => ['user'],
    fn: async (): Promise<{ name: string }> => (await fetch('/api/user')).json(),
    suspend: true,
  });
  return <h2>{user.data()?.name}</h2>;
}

function Page() {
  return (
    <Suspense fallback={() => <p>Loading...</p>}>
      <Profile />
    </Suspense>
  );
}
```

`Suspense` waits for queries created inside it with `suspend: true`. In JSX, pass children directly (the compiler wraps JSX children in a lazy getter so they run inside the boundary's scope); when calling `Suspense()` outside JSX, pass a factory function `() =>...`. Once the children have been shown, later refetches do not bring the fallback back; use the query's `isFetching()` for that. `onMount()` callbacks of the children run once they are shown.

### Render somewhere else

```tsx
import { portal, show, signal } from 'mikata';

function Help() {
  const [open, setOpen] = signal(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>Help</button>
      {show(open, () => portal(
        () => (
          <div role="dialog" aria-label="Help">
            <button onClick={() => setOpen(false)}>Close</button>
          </div>
        ),
        document.body,
      ))}
    </div>
  );
}
```

`portal()` takes an element or a CSS selector. The content keeps its context and is removed with its owner. The server leaves only a placeholder, so portal content first appears in the browser.

### Animate enter and leave

`transition()` works like `show()` and `transitionGroup()` like `each()`, with an options object at the end.

```tsx
import { signal, transition, transitionGroup } from 'mikata';

const [open, setOpen] = signal(false);
const [items, setItems] = signal([{ id: 1, name: 'First' }]);

<>
  <button onClick={() => setOpen(!open())}>Toggle</button>
  {transition(open, () => <p>Details</p>, undefined, { name: 'fade', duration: 200 })}

  <ul>
    {transitionGroup(
      items,
      (item, index) => <li>{index() + 1}. {item.name}</li>,
      () => <li>Nothing here</li>,
      { key: (item) => item.id, name: 'fade', duration: 200 },
    )}
  </ul>
</>
```

```css
.fade-enter-active,
.fade-leave-active { transition: opacity 200ms; }

.fade-enter-from,
.fade-leave-to { opacity: 0; }
```

With `name: 'fade'`, an entering element gets `fade-enter-from`, `fade-enter-active` and `fade-enter-to`; a leaving one gets the matching `fade-leave-*` classes.

- `duration` is the longest time to wait for the CSS to finish. It defaults to 300 ms, so raise it for longer animations.
- `appear: true` also animates the first render.
- `mode` is `'out-in'` or `'in-out'`; without it both elements animate together.
- `enterFrom`, `leaveTo` and the other class options replace individual class names.
- `onEnter(el, done)` and `onLeave(el, done)` run a JavaScript animation, with `onBefore*` and `onAfter*` hooks around them.

### Where next

- [Control flow](https://blowerydev.github.io/mikata/core/control-flow.md) covers `show`, `each` and `switchMatch`.
- [Queries & mutations](https://blowerydev.github.io/mikata/state/queries.md) covers loading and error state per query.
- [Overlays](https://blowerydev.github.io/mikata/ui/overlays.md) has ready-made dialogs, menus and tooltips.

---

## Props & lifecycle helpers

Props are getters, and components run once. These helpers keep both working when you forward props or connect to browser APIs.

### Defaults and forwarding

Destructuring or assigning props reads their value once. `mergeProps()` and `splitProps()` copy the getters instead, so the result keeps updating.

```tsx
import { mergeProps, splitProps } from 'mikata';

interface TagProps {
  tone?: 'info' | 'warning';
  title?: string;
  children?: Node | string;
}

function Tag(props: TagProps) {
  const [local, rest] = splitProps(props, ['tone', 'children']);
  const settings = mergeProps({ tone: 'info' }, local);
  return <span {...rest} data-tone={settings.tone}>{local.children}</span>;
}
```

Later sources win in `mergeProps()`, even when their value is `undefined`. A prop the caller leaves out is not copied, so the default stays.

### Props built in code

```ts
import { reactiveProps, signal } from 'mikata';
import { Button } from '@mikata/ui';

const [busy, setBusy] = signal(false);

// Equivalent to <Button loading={busy()}>, for props built in code.
const props = reactiveProps({ loading: busy });
const button = Button(props);
```

### A default for a changing value

```tsx
import { createDerivedSignal } from 'mikata';

function Quantity(props: { value?: number }) {
  const quantity = createDerivedSignal(() => props.value, 1);
  return <p>{quantity()} in your basket</p>;
}
```

The result is read-only. The second argument is used while the getter returns `null` or `undefined`, including after a prop that was set becomes empty.

### Timers, events and subscriptions

Each helper is SSR-safe and cleans up automatically when the component or effect that called it is disposed. `onMount()` runs inside the component's owning scope and also registers any cleanup function you return from its callback.

```tsx
import { onMount, signal, useEventListener, useInterval, useSubscription } from 'mikata';

function Status() {
  const [now, setNow] = signal('');
  const [online, setOnline] = signal(true);

  onMount(() => {
    useInterval(() => setNow(new Date().toLocaleTimeString()), 1000);
    useEventListener(window, 'online', () => setOnline(true));
    useEventListener(window, 'offline', () => setOnline(false));
    useSubscription(() => socket.subscribe(handleMessage));
  });

  return <p>{now()} {online() ? 'Online' : 'Offline'}</p>;
}
```

`useTimeout()` is the one-shot version of `useInterval()`. Both return the timer id (or `0` during SSR).

### Observe elements

```tsx
import { createRef, signal, useResizeObserver } from 'mikata';

function Panel() {
  const panel = createRef<HTMLDivElement>();
  const [width, setWidth] = signal(0);

  // Accepts a Ref directly (defers until mount) or a reactive getter.
  useResizeObserver(panel, ([entry]) => setWidth(entry.contentRect.width));

  return <div ref={panel}>{width()} px wide</div>;
}
```

`useResizeObserver()`, `useMutationObserver()`, and `useIntersectionObserver()` accept an element, a `Ref`, or a reactive getter, wait until mount when a ref is not yet attached, and return `null` during SSR.

### Scopes and async code

Effects, cleanup and context belong to the scope that is active when they are created. Save it with `getCurrentScope()` and return to it with `runWithOwner()`.

```tsx
import { effect, getCurrentScope, runWithOwner } from 'mikata';

function Editor() {
  const scope = getCurrentScope();

  async function start() {
    const editor = await loadEditor();
    // After an await there is no active scope, so name the owner.
    runWithOwner(scope, () => {
      effect(() => editor.setTheme(theme()));
    });
  }

  return <button onClick={start}>Start</button>;
}
```

`createScope()` makes a scope you dispose yourself. `isSignal()` and `isReactive()` test whether a value is a signal getter or a reactive object.

### Delay hydration

`hydrate()` can wait before it attaches to server HTML. `defer` is `'css'`, `'load'`, `'idle'` or a function that returns a promise. The same waits are exported as `whenStylesheetsReady()`, `whenLoad()` and `whenIdle(timeout?)`.

```tsx
import { hydrate } from 'mikata';

hydrate(() => <App />, document.getElementById('root')!, { defer: 'idle' });
```

### Where next

- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) covers signals, effects and cleanup.
- [UI utilities](https://blowerydev.github.io/mikata/ui/utilities.md) has ready-made signals for media queries, focus, hotkeys and more.
- [DevTools](https://blowerydev.github.io/mikata/tooling/devtools.md) shows which scope owns what.

---

## Framework comparison

Mikata sits in the fine-grained, compiled-leaning part of the UI landscape: JSX is compiled, components run once, and signals update DOM bindings directly. The comparison below is a mental-model guide, not a claim that one tool is best for every app.

| Framework | Similarities | Main difference |
| --- | --- | --- |
| React | JSX, components, event handlers, ecosystem familiarity. | React components re-render to produce new virtual trees. Mikata components run once and signals update the DOM bindings. |
| Solid | Signals, compiled JSX, fine-grained DOM updates. | Mikata's package stack, Kit integration, and runtime APIs are its own; do not assume Solid helpers or conventions exist unchanged. |
| Svelte | Compile-time output, direct DOM updates, low runtime overhead. | Svelte uses its own component syntax. Mikata keeps JSX and explicit signal reads. |
| Vue | Reactive state, templates/components, optional app framework patterns. | Vue components participate in Vue's component update system. Mikata uses signal subscriptions and compiled JSX bindings. |
| HTMX | Can reduce client-side state for server-driven interfaces. | HTMX treats the server as the primary UI engine. Mikata is for client-side interactivity with optional SSR through Kit. |

### Porting mental models

- From React: stop expecting component bodies to re-run on state changes.
- From Solid: the signal shape will feel familiar, but check Mikata APIs by name.
- From Svelte: keep JSX expressions explicit instead of relying on assignment syntax.
- From Vue: provide/inject exists, but components are plain setup functions.
- From HTMX: use Mikata where the browser owns meaningful interactive state.

### Choosing honestly

Choose Mikata when fine-grained updates, TypeScript JSX, and a modular package stack fit the project. Choose another ecosystem when its libraries, hiring pool, meta-framework conventions, or server-first model are the thing your product needs most.

### Performance checks

Mikata keeps the cross-framework benchmark suite outside the normal build so contributors can compare real app pressures without making every test run depend on optional framework packages. The suite covers static mounts, text updates, keyed list reorders, list churn, partial row updates, conditional branch disposal, controlled forms, event dispatch, nested updates, hydration where the framework harness can use real SSR markup, server rendering, and reactive fanout stress. The realistic flow layer adds route-style app-shell navigation, async data state transitions, large forms, table interactions, modal cleanup, context fanout, full-page SSR and hydration, leak sentinels, and scheduler batching pressure.

Run `pnpm bench:frameworks:quick` for a smoke comparison or `pnpm bench:frameworks:all` for the full JSON-producing run after installing the optional packages in `bench/frameworks`. Treat the results as diagnostic signals for finding gaps, not as release-gate numbers or marketing claims.

### Where next

- [Why Mikata](https://blowerydev.github.io/mikata/start/why-mikata.md) covers project fit and tradeoffs.
- [Components & JSX](https://blowerydev.github.io/mikata/core/runtime.md) explains the run-once component model.
