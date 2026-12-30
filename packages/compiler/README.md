<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/compiler

Vite plugin and Babel transform that compile JSX into direct DOM operations using @mikata/runtime helpers.

## Install

```bash
pnpm add -D @mikata/compiler
```

## When to use

- Vite apps that write Mikata JSX.
- Tooling that needs the lower-level Babel JSX transform.
- Debugging generated DOM helper output or HMR behavior.

## Exports

- `mikata default Vite plugin`
- `mikataJSXPlugin advanced Babel transform`
- `MikataPluginOptions type`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `mikata(options?)` | Vite plugin | Configures JSX preservation, __DEV__, transform, source maps, and HMR. |
| `MikataPluginOptions.dev` | Option | Enables development diagnostics; on unless Vite runs in production mode. |
| `MikataPluginOptions.hmr` | Option | Enables component hot replacement during Vite serve. |
| `MikataPluginOptions.generate` | Option | Output target: "dom" (default) emits DOM templates; "ssr" emits escaped HTML string emitters. |
| `MikataPluginOptions.runtimeImportSource` | Option | Customizes the module specifier used for compiled runtime helpers. |
| `MikataPluginOptions.serverImportSource` | Option | Customizes the module specifier used for compiled SSR helpers when generate is "ssr". |
| `mikataJSXPlugin` | Babel plugin | Low-level transform used by the Vite plugin. |

## Example

```ts
import { defineConfig } from 'vite';
import mikata from '@mikata/compiler';

export default defineConfig({
  plugins: [
    mikata({
      dev: process.env.NODE_ENV !== 'production',
      hmr: true,
    }),
  ],
});
```

## Documentation

- [Compiler guide](https://blowerydev.github.io/mikata/core/compiler)
- [Installation](https://blowerydev.github.io/mikata/start/install)
- [Tooling compiler docs](https://blowerydev.github.io/mikata/tooling/compiler)
- [Package reference](https://blowerydev.github.io/mikata/packages/compiler)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
