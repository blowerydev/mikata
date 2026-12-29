<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/eslint-plugin

ESLint rules and recommended configs that catch common Mikata component, signal, effect, and Kit route mistakes.

## Install

```bash
pnpm add -D @mikata/eslint-plugin eslint typescript-eslint
```

## When to use

- Apps that want guardrails for setup-runs-once components.
- Teams adopting Mikata signal and cleanup conventions.
- Kit apps that want route-specific lint rules.

## Exports

- `default plugin export`
- `rules named export`
- `configs.recommended, configs.recommended-kit`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `configs.recommended` | Config | Flat config with core Mikata rules under the @mikata/ prefix. |
| `configs.recommended-kit` | Config | The recommended rules plus Kit route rules for redirects and API route exports. |
| `configs.legacy-recommended, configs.legacy-recommended-kit` | Config | The same rule sets in .eslintrc format. |
| `rules` | Rules | Named rule modules for custom ESLint config composition. |
| `rules-of-setup` | Rule | Ensures setup-only APIs run in valid component/scope positions. |
| `require-effect-cleanup` | Rule | Flags effects/listeners/timers without cleanup. |
| `prefer-selector-in-each` | Rule | Warns when repeated rows compare a shared signal to each item key instead of using createSelector(). |

## Example

```js
import tseslint from 'typescript-eslint';
import mikata from '@mikata/eslint-plugin';

export default [
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    ...mikata.configs.recommended,
  },
];
```

## Documentation

- [ESLint docs](https://blowerydev.github.io/mikata/tooling/eslint)
- [Runtime lifecycle](https://blowerydev.github.io/mikata/core/runtime)
- [Package reference](https://blowerydev.github.io/mikata/packages/eslint-plugin)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
