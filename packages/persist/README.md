<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/persist

Storage-backed signals with localStorage, sessionStorage, IndexedDB, serialization, migration, and cross-tab sync support.

## Install

```bash
pnpm add @mikata/persist
```

## When to use

- User preferences that should survive reloads.
- Draft form state and small offline-friendly values.
- Versioned client storage with custom serializers.

## Exports

- `persistedSignal`
- `localStorageAdapter, sessionStorageAdapter`
- `indexedDBStorage`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `persistedSignal(key, initial, options?)` | State | Creates a [get, set, controls] signal synchronized to a storage adapter with optional debounce and onError. |
| `localStorageAdapter` | Storage | Default browser localStorage adapter. |
| `sessionStorageAdapter` | Storage | Per-tab storage adapter. |
| `indexedDBStorage({ dbName?, storeName? })` | Storage | Creates an async IndexedDB-backed storage adapter. |
| `migrate, serialize, deserialize` | Options | Customize versioning and non-JSON values. |

## Example

```ts
import { persistedSignal } from '@mikata/persist';

const [theme, setTheme] = persistedSignal('theme', 'system', {
  version: 1,
  sync: true,
});

setTheme('dark');
console.log(theme());
```

## Documentation

- [Persistence guide](https://blowerydev.github.io/mikata/state/persistence)
- [Theming](https://blowerydev.github.io/mikata/ui/theming)
- [Package reference](https://blowerydev.github.io/mikata/packages/persist)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
