<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/testing

Vitest-oriented render helpers, DOM queries, event helpers, and flush utilities for Mikata components.

## Install

```bash
pnpm add -D @mikata/testing vitest jsdom
```

## When to use

- Component tests that need a DOM container and cleanup.
- Event tests that should mirror browser input and focus behavior.
- Reactive assertions that need updates flushed predictably.

## Exports

- `renderComponent, renderContent`
- `fireEvent, waitForUpdate, flush`
- `flushSync`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `renderComponent(Component, props?)` | Render | Mounts a component into a new container in document.body and returns query helpers. |
| `renderContent(fn)` | Render | Mounts arbitrary DOM-producing content. |
| `fireEvent` | Events | Dispatches click, input, change, key, focus, blur, and submit events. |
| `waitForUpdate()` | Async | Flushes synchronous updates, then awaits one microtask. |
| `flush()` | Sync | Flushes pending reactive work immediately. |

## Example

```tsx
import { describe, expect, it } from 'vitest';
import { renderComponent, fireEvent, waitForUpdate } from '@mikata/testing';
import { Counter } from './Counter';

it('increments on click', async () => {
  const view = renderComponent(Counter, { initial: 0 });

  fireEvent.click(view.get('button'));
  await waitForUpdate();

  expect(view.text()).toContain('1');
  view.dispose();
});
```

## Documentation

- [Testing docs](https://blowerydev.github.io/mikata/tooling/testing)
- [Runtime rendering](https://blowerydev.github.io/mikata/core/rendering)
- [Package reference](https://blowerydev.github.io/mikata/packages/testing)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
