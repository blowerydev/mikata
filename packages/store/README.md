<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/store

Structured reactive stores, derived values, keyed selectors, async queries, mutations, invalidation, and SSR query collection.

## Install

```bash
pnpm add @mikata/store
```

## When to use

- Object-shaped client state that would be awkward as many signals.
- Async data with loading, error, retry, and invalidation state.
- SSR routes that need to collect query payloads before hydration.

## Exports

- `createStore, derived, createSelector`
- `createQuery, createMutation`
- `invalidateTag, collectAll`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createStore(initial)` | Store | Creates a reactive object and batched setter. |
| `derived(fn)` | Derived | Computed helper named for store use cases. |
| `createSelector(source)` | Selectors | Efficient keyed boolean checks for selected rows/items. |
| `createQuery(options)` | Async | Fetch state with cache keys, tags, retry, staleTime, and hydration support. |
| `createMutation(options)` | Mutations | Async write state with success/error callbacks. |
| `invalidateTag(tag), invalidateTags(tags)` | Cache | Marks queries with a matching tag stale and refetches them. |

## Example

```ts
import { createStore, createQuery, invalidateTag } from '@mikata/store';

const [filters, setFilters] = createStore({ search: '' });

const users = createQuery({
  key: () => ['users', filters.search],
  tags: ['users'],
  fn: async () => {
    const res = await fetch('/api/users?q=' + encodeURIComponent(filters.search));
    return res.json() as Promise<Array<{ id: string; name: string }>>;
  },
});

setFilters({ search: 'ada' });
invalidateTag('users');
```

## Documentation

- [Stores](https://blowerydev.github.io/mikata/state/stores)
- [Queries and mutations](https://blowerydev.github.io/mikata/state/queries)
- [Package reference](https://blowerydev.github.io/mikata/packages/store)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
