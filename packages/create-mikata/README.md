<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# create-mikata

Project scaffolder for Mikata apps with presets, package-manager detection, feature flags, and generated examples.

## Install

```bash
pnpm create mikata my-app
```

## When to use

- Starting a new Mikata app from a maintained template.
- Creating a router, Kit SSR, UI, testing, or full-stack starter.
- Checking how recommended app files are wired together.

## Exports

- `CLI command: create-mikata`
- `--template minimal|spa|ssr|full`
- `--router, --kit, --ui, --testing, --eslint`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `--template <preset>` | Preset | Selects minimal, spa, ssr, or full feature sets. |
| `--router / --kit` | Routing | Adds SPA router or Kit file routing and SSR setup. |
| `--ui / --icons` | Interface | Adds component styles, ThemeProvider, and icon examples. |
| `--form / --i18n / --store` | Features | Adds example code that uses the APIs re-exported by mikata. |
| `--testing / --eslint` | Tooling | Adds Vitest helpers and Mikata lint rules. |
| `--yes, --pm` | Automation | Skips prompts and chooses the install command hint. |

## Example

```shell
pnpm create mikata my-app --template full --pm pnpm
cd my-app
pnpm install
pnpm dev
```

## Documentation

- [Installation](https://blowerydev.github.io/mikata/start/install)
- [Project structure](https://blowerydev.github.io/mikata/start/project-structure)
- [create-mikata tooling](https://blowerydev.github.io/mikata/tooling/create-mikata)
- [Package reference](https://blowerydev.github.io/mikata/packages/create-mikata)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
