<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/icons

SVG icon primitives, built-in icons, and a createIcon helper compatible with Lucide-style icon node tuples.

## Install

```bash
pnpm add @mikata/icons
```

## When to use

- Buttons, menus, navigation, and status UI that need consistent SVG icons.
- Custom icon sets represented as icon-node tuples.
- Apps that use @mikata/ui icon props.

## Exports

- `createIcon`
- `Copy, Check, Github, Sun, Moon`
- `IconNode, IconProps`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createIcon(node, props?)` | Render | Creates an SVG element from an icon tuple. |
| `ChevronUp, ChevronDown, ChevronLeft, ChevronRight, ExternalLink` | Icons | Direction and link icons. |
| `Info, Warning, CheckCircle, ErrorCircle` | Icons | Status icons. |
| `Check, Close, Copy, Edit, Minus, Plus, Refresh, Search, Trash` | Icons | Action icons. |
| `DotsVertical, Eye, EyeOff, Github, Home, Menu, Monitor, Moon, Settings, Star, Sun, User` | Icons | Menu, visibility, theme and other icons. |
| `IconNode` | Type | Tuple representation of an SVG root and children. |
| `IconProps` | Type | Size, stroke width, class, aria, and SVG attributes. |

## Example

```tsx
import { createIcon, Github } from '@mikata/icons';

export function GitHubLink() {
  return (
    <a href="https://github.com/blowerydev/mikata" aria-label="Mikata on GitHub">
      {createIcon(Github, { size: 18 })}
    </a>
  );
}
```

## Documentation

- [UI actions](https://blowerydev.github.io/mikata/ui/actions)
- [UI overview](https://blowerydev.github.io/mikata/ui/overview)
- [Package reference](https://blowerydev.github.io/mikata/packages/icons)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
