<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/store

Structured reactive stores, keyed selectors, shared-cache async queries, mutations, invalidation, and SSR query collection.

## Install

```bash
pnpm add @mikata/store
```

## When to use

- Object-shaped client state that would be awkward as many signals.
- Async data with shared client caching, in-flight deduplication, optimistic updates, retry, and invalidation.
- SSR routes that need to collect query payloads before hydration.

## Exports

- `createStore, createSelector`
- `createQuery, createMutation`
- `createQueryClient, provideQueryClient, useQueryClient`
- `invalidateTags, collectAll`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createStore(initial)` | Store | Creates a reactive object and batched setter with deep read-only protection in dev mode. |
| `createSelector(source)` | Selectors | Efficient keyed boolean checks for selected rows/items. |
| `createQuery(options)` | Async | Fetch state with shared client caching, in-flight dedup, tags, retry, staleTime, keepPreviousData, and hydration. |
| `createQueryClient, provideQueryClient, useQueryClient` | Cache | Create/provide a shared QueryClient with getQueryData, setQueryData, prefetchQuery, and invalidateQueries. |
| `createMutation(options)` | Mutations | Async write state with mutate, throwing mutateAsync, isError/isSuccess, and tag invalidation. |
| `invalidateTags(tags)` | Cache | Marks queries matching a tag or list of tags stale and refetches them. |

## Example

```ts
import { createStore, createQuery, invalidateTags } from '@mikata/store';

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
invalidateTags('users');
```

## Documentation

- [Stores](https://blowerydev.github.io/mikata/state/stores)
- [Queries and mutations](https://blowerydev.github.io/mikata/state/queries)
- [Package reference](https://blowerydev.github.io/mikata/packages/store)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
