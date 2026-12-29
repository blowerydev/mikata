<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/testing

Vitest-oriented render helpers, DOM queries, event helpers, and flush utilities for Mikata components.

## Install

```bash
pnpm add -D @mikata/testing vitest jsdom
```

## When to use

- Component tests that need a DOM container, accessible queries, and automatic cleanup.
- Event tests that should mirror browser input and focus behavior.
- Reactive and async assertions that need deterministic flushing.

## Exports

- `renderComponent, renderContent, cleanup`
- `fireEvent, waitFor, waitForUpdate, flush`
- `flushSync`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `renderComponent(Component, props?)` | Render | Mounts a component into document.body and returns DOM + accessible query helpers (getByRole, getByLabelText, getByTestId). |
| `renderContent(fn)` | Render | Mounts arbitrary DOM-producing content. |
| `cleanup()` | Lifecycle | Disposes all mounted test trees (ideal for afterEach(cleanup)). |
| `fireEvent` | Events | Dispatches click, input, change, key, focus, blur, and submit events. |
| `waitFor(assertion, options?), waitForUpdate()` | Async | Polls an assertion across reactive flushes, or flushes and awaits one microtask. |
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
