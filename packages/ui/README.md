<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/ui

Themeable component library with layout, typography, inputs, buttons, feedback, data display, navigation, overlays, and utility hooks.

## Install

```bash
pnpm add @mikata/ui
```

## When to use

- Apps that need accessible components with one theme system.
- Admin tools, dashboards, and forms that need consistent controls.
- Teams that want utility hooks alongside components.

## Exports

- `ThemeProvider, createTheme, applyThemeToDocument`
- `Button, TextInput, Modal, Table, Tabs`
- `createDisclosure, createClipboard, onHotkeys`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `ThemeProvider, createTheme` | Theme | Provide tokens, color scheme, direction, and component defaults. |
| `defaultTheme, darkTheme, BUILT_IN_COLORS` | Theme | The base tokens, their dark values, and the built-in palette names. |
| `toast` | Feedback | Show, update and dismiss notifications from code. |
| `Layout components` | Layout | Box, Stack, Group, Grid, Flex, Container, AppShell, ScrollArea, and more. |
| `Input components` | Inputs | Text, select, checkbox, slider, date, file, chip, and rating controls. See Component props for all of them. |
| `Overlay components` | Overlays | Modal, Drawer, Popover, Tooltip, HoverCard, Overlay, and Affix. |
| `create* and on* helpers` | Utilities | Disclosure, clipboard, media query, storage, hotkeys, focus trap, and observers. |

## Example

```tsx
import { ThemeProvider, Button, TextInput, Stack } from '@mikata/ui';
import '@mikata/ui/styles.css';

export function Signup() {
  return (
    <ThemeProvider>
      <Stack gap="md">
        <TextInput label="Email" type="email" />
        <Button variant="filled">Create account</Button>
      </Stack>
    </ThemeProvider>
  );
}
```

## Documentation

- [UI overview](https://blowerydev.github.io/mikata/ui/overview)
- [Component props](https://blowerydev.github.io/mikata/ui/components)
- [UI utilities](https://blowerydev.github.io/mikata/ui/utilities)
- [Theming](https://blowerydev.github.io/mikata/ui/theming)
- [Actions](https://blowerydev.github.io/mikata/ui/actions)
- [Package reference](https://blowerydev.github.io/mikata/packages/ui)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
