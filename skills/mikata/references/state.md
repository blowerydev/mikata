# Mikata — State, Queries, Persistence, i18n & Forms

> @mikata/store, createQuery/createMutation, @mikata/persist, @mikata/i18n, and @mikata/form with schema resolvers.

## Stores

`@mikata/store` adds a small structured-state layer on top of Mikata reactivity. Use it when a feature wants one object-shaped state model instead of several separate signals.

### Create a store

`createStore()` returns a read-only reactive object and a setter. The setter accepts a partial object or a draft callback, and updates are batched so dependent computations run once.

```ts
import { computed } from '@mikata/reactivity';
import { createStore } from '@mikata/store';

const [cart, setCart] = createStore({
  items: [
    { id: 'tea', name: 'Tea', price: 6, quantity: 2 },
  ],
  coupon: '',
});

const subtotal = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0),
);

setCart((draft) => {
  draft.items.push({ id: 'mug', name: 'Mug', price: 14, quantity: 1 });
});

setCart({ coupon: 'WELCOME' });
```

| API | Use |
| --- | --- |
| `createStore(initial)` | Creates a reactive object and `setStore` function. |
| `setStore(partial)` | Assigns one or more top-level fields. |
| `setStore(draft =>...)` | Mutates the internal reactive draft; consecutive updates auto-batch on the microtask. |

### Selectors

`createSelector()` is re-exported from `@mikata/reactivity`. It is useful for keyed UI state, where many rows need to ask whether they match the same selected value.

```tsx
import { createStore, createSelector } from '@mikata/store';

const [todos, setTodos] = createStore({
  items: [
    { id: 'a', title: 'Ship docs', done: false },
    { id: 'b', title: 'Tag release', done: true },
  ],
});

const isSelected = createSelector(() => activeTodoId());

export function TodoList() {
  return (
    <ul>
      {todos.items.map((todo) => (
        <li class={{ selected: isSelected(todo.id) }}>
          <label>
            <input
              type="checkbox"
              checked={todo.done}
              onChange={() =>
                setTodos((draft) => {
                  draft.items.find((item) => item.id === todo.id)!.done = !todo.done;
                })
              }
            />
            {todo.title}
          </label>
        </li>
      ))}
    </ul>
  );
}
```

### Mutation rules

Update stores through the setter. In development, direct writes and deletions in the returned store and its nested plain objects and arrays log an error and throw. Callbacks and class instances are preserved by reference. Changes within a class instance, `Date`, `Map` or `Set` are neither tracked nor reported, so set a new one to trigger updates. Arrays are supported inside a store object, but creating a store from an array root is discouraged.

### SSR registry

The package also exports query registry helpers used by server rendering: `beginCollect`, `collectAll`, `endCollect`, `readHydratedData`, and `stableStringify`. Most apps use these indirectly through queries and the server integration.

### Where next

- [Queries & mutations](https://blowerydev.github.io/mikata/state/queries.md) adds async data fetching and invalidation.
- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) covers the signals and computations stores build on.

---

## Queries & mutations

Queries wrap async reads in Mikata signals. They track status, cache hydrated SSR data, abort obsolete requests, retry failures, and refetch when their reactive key changes.

### Create a query

Provide a reactive `key` and an async `fn`. The fetch function receives the current key and an `AbortSignal` so it can cancel older requests when the key changes.

```tsx
import { createQuery } from '@mikata/store';

const userQuery = createQuery({
  key: () => ['user', userId()],
  fn: async ([, id], { signal }) => {
    const res = await fetch(`/api/users/${id}`, { signal });
    if (!res.ok) throw new Error('Could not load user');
    return res.json() as Promise<User>;
  },
  enabled: () => userId() !== null,
  staleTime: 30_000,
  maxCacheEntries: 25,
  retry: 2,
  tags: () => ['user', `user:${userId()}`],
});

export function UserPanel() {
  return (
    <section>
      {userQuery.isLoading() && <p>Loading...</p>}
      {userQuery.isError() && <p>{userQuery.error()?.message}</p>}
      {userQuery.isSuccess() && <h2>{userQuery.data()?.name}</h2>}
    </section>
  );
}
```

| Result field | Meaning |
| --- | --- |
| `data` | Read signal for the latest successful value. |
| `error` | Read signal for the latest failure. |
| `status` | `'idle'`, `'loading'`, `'error'`, or `'success'`. |
| `isFetching` | True while any fetch is in flight, including background refetches. |
| `refetch()` | Runs the query function with the current key. |

### Cache keys and SSR

Keys are deterministically stringified for hydration. During server rendering, queries register with the SSR registry so the renderer can await the first fetch and embed the data. Queries sharing a key fetch once and all render the result. Failed server fetches are not retried by default (retries would hold up the render); the client fetches again with its normal retry policy.

On the client, matching keys read from `window.__MIKATA_STATE__` instead of fetching. That payload only describes the page as served, so each key is dropped after the hydration pass: a query created later, after a client-side navigation, fetches fresh data. If the server uses a custom `stateGlobal`, call `setHydrationGlobal()` with the same name on the client.

### Shared cache and QueryClient

Standalone `createQuery()` calls keep a private cache so unrelated queries cannot collide on short keys or leak across SSR requests. To share cache and deduplicate concurrent in-flight fetches across components, create a client with `createQueryClient()` and provide it via `provideQueryClient()` (or pass `client` directly). Read the active client from descendants with `useQueryClient()`, call `client.setQueryData(key, value)` for optimistic updates, `client.getQueryData(key)` to inspect cached entries, or `client.prefetchQuery(...)` to warm the cache ahead of time.

### Mutations and tags

Mutations expose `status`, `isLoading`, `isError`, `isSuccess`, non-throwing `mutate()`, and throwing `mutateAsync()`. Tag invalidations via `invalidateTags()` refetch matching queries once even when several tags overlap.

```ts
import { createMutation, invalidateTags, useQueryClient } from '@mikata/store';

const client = useQueryClient();

const saveUser = createMutation({
  fn: async (input: UserPatch) => {
    const res = await fetch(`/api/users/${input.id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error('Could not save user');
    return res.json() as Promise<User>;
  },
  onSuccess: (user) => {
    client.setQueryData(['user', user.id], user);
  },
  invalidates: (user) => ['user', `user:${user.id}`],
});

await saveUser.mutate({ id: '42', name: 'Ada' });
await saveUser.mutateAsync({ id: '42', name: 'Ada' }); // throws on error
await invalidateTags('user');
```

### Loading strategies

- Use `initialData` when a parent route already loaded the first value.
- Use `enabled` to wait for required params or auth state.
- Use `suspend: true` inside a Mikata `<Suspense>` boundary for the first fetch only.
- Use `keepPreviousData: true` when switching keys should keep the previous key's data visible while the new key loads (by default, data clears on an uncached key switch to avoid stale-data bleed).
- Use `retry: false` for validation-style requests that should fail immediately.
- Use `staleTime` to reuse data when a key comes back while it is still fresh, such as switching tabs back and forth. Explicit `refetch()` and tag invalidation always fetch.
- Set `maxCacheEntries` to give a query its own bounded LRU cache (default 100 entries on the shared client, or zero to disable reuse).

### Where next

- [Stores](https://blowerydev.github.io/mikata/state/stores.md) covers structured client state.
- [API routes](https://blowerydev.github.io/mikata/app/api-routes.md) shows a server endpoint shape that pairs well with queries.

---

## Persistence

`@mikata/persist` mirrors a signal into browser storage and keeps local-storage values synchronized across tabs. The returned value behaves like a signal tuple with a few persistence controls attached.

### Persist a signal

`persistedSignal(key, initialValue, options)` returns `[get, set, controls]` (and also exposes `ready`, `clear()`, and `dispose()` directly on the returned tuple). The default storage is localStorage.

```ts
import { persistedSignal } from '@mikata/persist';

const [colorScheme, setColorScheme, controls] = persistedSignal('theme', 'system', {
  storage: 'local',
  version: 2,
  debounce: 150,
  migrate: (oldValue) => oldValue === 'dark' ? 'dark' : 'system',
  onError: (err, op) => console.warn('persist failed:', op, err),
});

setColorScheme('dark');
await controls.ready;
```

| Option | Default | Use |
| --- | --- | --- |
| `storage` | `'local'` | `'local'`, `'session'`, or a custom adapter. |
| `sync` | True for local, false for session. | Broadcasts changes to other tabs when enabled. |
| `serialize` | `JSON.stringify` | Converts values before writing storage. |
| `deserialize` | `JSON.parse` | Converts stored strings back into app values. |
| `version` | Unset. | Wraps values as versioned payloads and enables migration. |
| `debounce` | `0` | Debounces storage writes and cross-tab broadcasts while keeping the signal synchronous. |
| `onError` | Unset. | Called with `(error, op)` when storage read, write, or clear fails. |

### Storage adapters

Built-in adapters cover localStorage, sessionStorage, and IndexedDB. Web-storage adapters are SSR-safe no-ops when storage globals are not available. IndexedDB reads are async, so await `ready` when first paint depends on the stored value.

```ts
import { indexedDBStorage, persistedSignal } from '@mikata/persist';

const drafts = persistedSignal('drafts', [], {
  storage: indexedDBStorage({
    dbName: 'acme',
    storeName: 'drafts',
  }),
});

await drafts.ready;
```

### Custom values

Use custom serializers for values JSON cannot restore by itself, such as dates, maps, or compact encoded payloads.

```ts
import { persistedSignal } from '@mikata/persist';

const lastSeen = persistedSignal('last-seen', new Date(0), {
  serialize: (value) => value.toISOString(),
  deserialize: (raw) => new Date(raw),
});
```

### Cross-tab sync

Local storage uses `BroadcastChannel` when available and falls back to the browser `storage` event. Remote writes are applied without echoing back, so two tabs do not loop updates forever.

### Cleanup

Call `clear()` to remove the stored value and reset to the initial value. Call `dispose()` if you create persistent signals in short-lived scopes and need to stop cross-tab listeners.

### Where next

- [Stores](https://blowerydev.github.io/mikata/state/stores.md) covers non-persistent structured state.
- [Reactivity](https://blowerydev.github.io/mikata/core/reactivity.md) explains the signal tuple shape that persistence follows.

---

## i18n

`@mikata/i18n` provides reactive locale state, typed dot-path translation keys, fallback dictionaries, async locale loading, plural helpers, and cached `Intl` formatters.

### Create an instance

`createI18n()` accepts the initial locale, fallback locale, preloaded messages, and an optional loader. Locale switches wait for the loader before updating the reactive locale signal.

```tsx
import { createI18n, provideI18n } from '@mikata/i18n';

const messages = {
  en: {
    nav: { home: 'Home' },
    greeting: 'Hello {{name}}',
    inbox: {
      one: '{{count}} message',
      other: '{{count}} messages',
    },
  },
  fr: {
    nav: { home: 'Accueil' },
    greeting: 'Bonjour {{name}}',
    inbox: {
      one: '{{count}} message',
      other: '{{count}} messages',
    },
  },
};

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages,
  loader: (locale) => fetch(`/i18n/${locale}.json`).then((r) => r.json()),
});

export function App() {
  provideI18n(i18n);
  return <Shell />;
}
```

### Use translations

Provide the instance near the app root, then call `useI18n()` in descendant components. The returned `locale` and `loading` values are read signals.

```tsx
import { useI18n } from '@mikata/i18n';

export function Header() {
  const { t, fmt, locale, setLocale, loading } = useI18n<typeof messages.en>();

  return (
    <header>
      <a href="/">{t('nav.home')}</a>
      <p>{t('greeting', { name: 'Ada' })}</p>
      <p>{t.plural('inbox', 3)}</p>
      <p>{fmt.number(1234.5, { style: 'currency', currency: 'USD' })}</p>
      <button disabled={loading()} onClick={() => setLocale(locale() === 'en' ? 'fr' : 'en')}>
        {locale()}
      </button>
    </header>
  );
}
```

| API | Use |
| --- | --- |
| `t(key, params)` | Resolves a string key and interpolates values. |
| `t.plural(key, count, params)` | Chooses a plural category with `Intl.PluralRules`. |
| `setLocale(locale)` | Loads messages if needed, then updates the locale signal. |
| `fmt` | Locale-reactive number, date, relative time, and list formatters. |

### ICU messages

The default formatter supports a practical ICU subset: interpolation, number, date, time, plural, selectordinal, select, exact plural matches, and `#` inside plural arms. Pass a custom formatter when you need full ICU features such as offsets or rich-text arms.

```ts
const messages = {
  en: {
    updated: 'Updated {when, date, medium}',
    tasks: '{count, plural, =0 {No tasks} one {# task} other {# tasks}}',
    role: '{role, select, admin {Admin} editor {Editor} other {User}}',
  },
};
```

### Missing keys

Missing keys fall back to the fallback locale first. If the key is still missing, `onMissingKey` can return a custom string; otherwise development builds warn and return the key.

### UI labels

Treat every user-facing label as data: navigation text, button labels, empty states, validation copy, table headings, ARIA labels, and toast messages. Keep keys stable and let components react to locale changes through `t()` and `fmt`.

### Where next

- [Context](https://blowerydev.github.io/mikata/core/context.md) explains the provider model used by `provideI18n()`.
- [Persistence](https://blowerydev.github.io/mikata/state/persistence.md) shows how to store a preferred locale locally.

---

## Forms

`@mikata/form` keeps the values, errors, touched and dirty state of a form. For one or two inputs, [model binding](https://blowerydev.github.io/mikata/core/model-binding.md) is enough. To post to a Kit route that also works without JavaScript, use [actions](https://blowerydev.github.io/mikata/app/actions.md).

### Create a form

```tsx
import { createForm } from '@mikata/form';
import { Button, Checkbox, TextInput } from '@mikata/ui';

function SignupForm() {
  const form = createForm({
    initialValues: { email: '', terms: false },
    validate: {
      email: (value) => (/^\S+@\S+$/.test(String(value)) ? null : 'Enter a valid email'),
      terms: (value) => (value ? null : 'Accept the terms to continue'),
    },
  });

  return (
    <form onSubmit={form.onSubmit((values) => signUp(values))}>
      <TextInput type="email" label="Email" {...form.getInputProps('email')} />
      <Checkbox label="I accept the terms" {...form.getInputProps('terms', { type: 'checkbox' })} />
      <Button type="submit">Sign up</Button>
    </form>
  );
}
```

`getInputProps(path)` connects a field by its dotted path, such as `address.city`. Pass `{ type: 'checkbox' }` for checkboxes and switches. `onSubmit()` prevents the browser's submit, validates, and then calls your handler or an optional second handler that receives the errors. The first invalid field is focused.

### Plain inputs

Mikata UI inputs show the error themselves. On a native element, take `error` out of the props and render it.

```tsx
import { show } from 'mikata';
import { createForm } from '@mikata/form';

const form = createForm({ initialValues: { name: '' } });
const { error, ...nameProps } = form.getInputProps('name');

<label>
  Name
  <input {...nameProps} />
  {show(() => error?.(), (message) => <span role="alert">{message}</span>)}
</label>
```

### When validation runs

| Option | Default | Effect |
| --- | --- | --- |
| `validateInputOnChange` | `false` | Validates a field as it changes |
| `validateInputOnBlur` | `false` | Validates a field when it loses focus |
| `clearInputErrorOnChange` | `true` | Clears a field's error as soon as it changes |
| `asyncDebounceMs` | `0` | Delays validation on change |

`validate` is an object of field validators, or one function that receives all values and returns errors keyed by path. A field validator gets the value (typed `unknown`), all values, and the path. Call `validate()` or `validateField(path)` to run them yourself.

### Async validation & submission

A field validator can return a promise. It runs on change or blur when those options are on, and pending debounce timers are cleaned up automatically when the component scope disposes. Call `validateAsync()` to await all sync and async field validators. `onSubmit()` awaits async validators and async `onValid` handlers while exposing `form.isSubmitting()`.

```ts
import { createForm } from '@mikata/form';

const form = createForm({
  initialValues: { username: '' },
  validateInputOnChange: true,
  asyncDebounceMs: 300,
  validate: {
    username: async (value) =>
      (await isUsernameTaken(String(value))) ? 'That name is taken' : null,
  },
});

const submit = form.onSubmit(async (values) => {
  const result = await createAccount(values);
  // The server has the final say.
  if (result.error) form.setFieldError('username', result.error);
});

// Check form.isSubmitting() to disable the submit button while pending.
```

### Schema libraries

Each resolver has its own import path, so only the one you use is bundled. All accept a `messages` option for custom or translated errors.

```ts
import { z } from 'zod';
import { createForm } from '@mikata/form';
import { zodResolver } from '@mikata/form/resolvers/zod';

const accountSchema = z.object({
  email: z.string().email(),
  address: z.object({ city: z.string().min(1) }),
});

const form = createForm({
  initialValues: { email: '', address: { city: '' } },
  validate: zodResolver(accountSchema, {
    messages: (issue) => (issue.path.join('.') === 'address.city' ? 'City is required' : null),
  }),
});
```

| Import from | Function | Note |
| --- | --- | --- |
| `@mikata/form/resolvers/zod` | `zodResolver` | Zod 3 and 4 |
| `@mikata/form/resolvers/valibot` | `valibotResolver` | Requires `{ safeParse }` from Valibot as an option |
| `@mikata/form/resolvers/yup` | `yupResolver` | Synchronous schemas only |
| `@mikata/form/resolvers/joi` | `joiResolver` |  |
| `@mikata/form/resolvers/superstruct` | `superstructResolver` |  |

### Lists and nested fields

`fieldArray(path)` is memoized per path and gives every item a stable key (updated atomically inside a batch), so inputs keep their focus when items are added, removed or moved. `scope(path)` returns the same field methods and a reactive `errors` getter relative to that path.

```tsx
import { each } from 'mikata';
import { createForm } from '@mikata/form';
import { Button, TextInput } from '@mikata/ui';

function TeamForm() {
  const form = createForm({ initialValues: { members: [{ name: '' }] } });
  const members = form.fieldArray<{ name: string }>('members');

  return (
    <form onSubmit={form.onSubmit(saveTeam)}>
      {each(
        () => members.entries(),
        (entry, index) => (
          <div>
            <TextInput label="Name" {...form.scope(entry.path).getInputProps('name')} />
            <Button onClick={() => members.remove(index())}>Remove</Button>
          </div>
        ),
        undefined,
        { key: (entry) => entry.key },
      )}
      <Button onClick={() => members.append({ name: '' })}>Add member</Button>
    </form>
  );
}
```

The list also has `prepend`, `insert`, `move`, `swap`, `replace` and `clear`. `createFieldArray(form, path)` is the same thing as a function.

### Read and change state

- `values`, `getValue(path)`, `setFieldValue(path, value)` and `setValues()` read and write values with typed dot-path inference (`FieldPath` / `FieldPathValue`) and per-field reactivity.
- `isDirty(path?)`, `isTouched(path?)`, `isValid()` and `isSubmitting()` report reactive status.
- `watch(path, callback)` calls back when a field changes and returns a function that stops it.
- `reset()` returns to the initial values; `initialize(values)` sets new ones, for example after loading a record.
- `setErrors()` and `setFieldError()` show errors from the server.
- `transformValues` applies to `getTransformedValues()` only. `onSubmit` receives the untransformed values.

### Where next

- [Inputs](https://blowerydev.github.io/mikata/ui/inputs.md) shows the fields that accept these props.
- [Actions & forms](https://blowerydev.github.io/mikata/app/actions.md) covers server-side submission.
- [@mikata/form](https://blowerydev.github.io/mikata/packages/form.md) lists every export.
