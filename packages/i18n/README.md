<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/i18n

Locale switching, reactive translations, interpolation, plural rules, ICU message formatting, and formatter hooks.

## Install

```bash
pnpm add @mikata/i18n
```

## When to use

- Apps with multiple locales or runtime locale switching.
- Messages with variables, plurals, or simple ICU syntax.
- Component trees that need a shared translation context.

## Exports

- `createI18n, provideI18n, useI18n`
- `formatIcu, parseIcu, looksLikeIcu`
- `formatMessage, interpolate`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createI18n(options)` | Instance | Creates locale state, translator, dictionary loading, and formatters. |
| `provideI18n, useI18n` | Context | Share and consume an i18n instance from components. |
| `t(key, params?)` | Translate | Reactive translation function returned by the instance. |
| `formatMessage, interpolate` | Messages | Format templates and replace named values. |
| `formatIcu, parseIcu` | ICU | Format and inspect ICU-like messages. |

## Example

```tsx
import { createI18n, provideI18n, useI18n } from '@mikata/i18n';

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages: {
    en: { hello: 'Hello, {{name}}!' },
    fr: { hello: 'Bonjour, {{name}}!' },
  },
});

export function App() {
  provideI18n(i18n);
  const { t, setLocale } = useI18n();

  return <button onClick={() => setLocale('fr')}>{t('hello', { name: 'Ada' })}</button>;
}
```

## Documentation

- [i18n guide](https://blowerydev.github.io/mikata/state/i18n)
- [UI labels and direction](https://blowerydev.github.io/mikata/ui/theming)
- [Package reference](https://blowerydev.github.io/mikata/packages/i18n)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
