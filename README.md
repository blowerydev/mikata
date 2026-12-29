# Mikata

A reactive UI framework for the web. Signals for state, JSX compiled to real DOM operations, and components that run exactly once.

**Docs:** [blowerydev.github.io/mikata](https://blowerydev.github.io/mikata/)

## Why Mikata

- **No virtual DOM.** JSX compiles to direct DOM operations.
- **Components run once.** Logic is set up once instead of re-running on every update.
- **Fine-grained reactivity.** Signals and computed values update only what changed.
- **Composable by default.** Control flow is done with functions like `show()` and `each()`.

## Quick start

```bash
pnpm create mikata my-app
pnpm create mikata my-app --template full
pnpm create mikata my-app --router --ui --icons
```

Add `--yes` to skip the prompts. Available features include `router`, `ui`, `icons`, `form`, `i18n`, `store`, `persist`, `testing`, `eslint`, `tailwind`, and `kit`.

Install individual packages:

```bash
pnpm add @mikata/runtime @mikata/reactivity
pnpm add -D @mikata/compiler
```

Or install the umbrella package. Compiled JSX imports the runtime and reactivity packages directly, so add those too:

```bash
pnpm add mikata @mikata/runtime @mikata/reactivity
pnpm add -D @mikata/compiler
```

Then add the compiler to your Vite config:

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';

export default defineConfig({ plugins: [mikata()] });
```

For type checking, set `"jsx": "preserve"` and `"jsxImportSource": "mikata"` in `tsconfig.json` (or `"@mikata/runtime"` without the umbrella package).

## Example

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
        {/* Rows are keyed by item reference: `toggle` gives only the
            changed todo a new object, so only that row is recreated. */}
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

## What's included

Mikata can be used as a small reactive runtime or as a fuller app stack.

- `mikata`: umbrella package that re-exports reactivity, runtime, router, store, form, and i18n
- Core: `@mikata/reactivity`, `@mikata/runtime`, `@mikata/compiler`
- App stack: `@mikata/router`, `@mikata/server`, `@mikata/kit`
- Extras: `@mikata/ui`, `@mikata/store`, `@mikata/persist`, `@mikata/i18n`, `@mikata/form`, `@mikata/icons`, `@mikata/testing`, `@mikata/eslint-plugin`
- Scaffolding: `create-mikata`

The docs site goes into package-level detail, SSR, routing, UI components, forms, and deployment patterns.

## Common use cases

- Build client-rendered apps with signals and direct DOM updates
- Add file-based routing and SSR with `@mikata/kit`
- Render on the server with `@mikata/server` and hydrate on the client
- Use `@mikata/ui` for prebuilt components that still feel like plain JSX

## AI & LLM docs

Because Mikata uses setup-once components, `[getter, setter]` signals, and function-based control flow rather than React/Vue/Solid patterns, machine-readable docs are generated directly from the docs site on every build:

- **Index & mental model:** [`llms.txt`](https://blowerydev.github.io/mikata/llms.txt) (also mirrored at [`llms.txt`](llms.txt))
- **Topic bundles:** [`/llms/core.md`](https://blowerydev.github.io/mikata/llms/core.md), [`/llms/kit.md`](https://blowerydev.github.io/mikata/llms/kit.md), [`/llms/state.md`](https://blowerydev.github.io/mikata/llms/state.md), [`/llms/ui.md`](https://blowerydev.github.io/mikata/llms/ui.md), [`/llms/ui-props.md`](https://blowerydev.github.io/mikata/llms/ui-props.md), [`/llms/tooling.md`](https://blowerydev.github.io/mikata/llms/tooling.md), [`/llms/packages.md`](https://blowerydev.github.io/mikata/llms/packages.md)
- **Single-file reference:** [`llms-full.txt`](https://blowerydev.github.io/mikata/llms-full.txt)
- **Per-page Markdown:** append `.md` to any docs route (for example, [`/core/reactivity.md`](https://blowerydev.github.io/mikata/core/reactivity.md))
- **Agent Skill:** [`skills/mikata/`](skills/mikata/SKILL.md) (progressive-disclosure skill for coding agents)

## Development

The [project roadmap](docs/roadmap.md) tracks stability fixes, upcoming features and release checks.

Requires Node 20.19+, 22.13+ or 24+, and pnpm 10+.

```bash
pnpm install
pnpm build
pnpm test:run
pnpm dev
pnpm dev:ssr
pnpm dev:kit
pnpm --filter @mikata/ui dev
```

Repo layout:

- `packages/`: publishable packages
- `examples/`: runnable example apps
- `playground/`: dev-only app wired to workspace packages
- `integration/`: cross-package integration tests
- `apps/docs/`: source for the docs site and LLM docs generator (`pnpm docs:llms`)
- `skills/mikata/`: progressive-disclosure Agent Skill generated from the docs
- `bench/`: performance benchmarks
- `docs/`: project roadmap
- `scripts/`: repository tooling

## License

MIT (c) Brandon Lowery
