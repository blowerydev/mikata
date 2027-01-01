# `@mikata/ui` Component Props Reference

107 components extracted directly from `@mikata/ui` TypeScript declarations.

Common conventions: unless stated otherwise, components accept `class` and `ref` for the root element; multi-part components accept `classNames`; `MikataColor` accepts any built-in palette or custom theme color; sizes are `'xs'` through `'xl'`.

## Layout

### Box

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `component` | `string` | No |  |
| `children` | `MikataContent` | No |  |

### Stack

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `direction` | `'column' \| 'row'` | No |  |
| `gap` | `MikataSize` | No |  |
| `align` | `string` | No |  |
| `justify` | `string` | No |  |
| `wrap` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<StackParts>` | No |  |
| `children` | `MikataContent` | No |  |

### Group

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `gap` | `MikataSize` | No |  |
| `align` | `string` | No |  |
| `justify` | `string` | No |  |
| `wrap` | `boolean` | No |  |
| `grow` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<GroupParts>` | No |  |
| `children` | `MikataContent` | No |  |

### Grid

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `columns` | `number` | No | Number of equal columns (default: 12) |
| `gap` | `MikataSize` | No | Gap between grid cells |
| `align` | `'stretch' \| 'start' \| 'center' \| 'end'` | No | Vertical alignment of items |
| `children` | `MikataContent` | No |  |

### GridCol

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `span` | `number \| 'auto'` | No | Number of columns this cell spans (default: 1) |
| `offset` | `number` | No | Number of leading columns to offset before this cell |
| `order` | `number` | No | Explicit CSS flex/grid order |
| `children` | `MikataContent` | No |  |

### Flex

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `direction` | `'row' \| 'column' \| 'row-reverse' \| 'column-reverse'` | No |  |
| `wrap` | `'wrap' \| 'nowrap' \| 'wrap-reverse'` | No |  |
| `align` | `string` | No |  |
| `justify` | `string` | No |  |
| `gap` | `MikataSize \| string` | No |  |
| `rowGap` | `MikataSize \| string` | No |  |
| `columnGap` | `MikataSize \| string` | No |  |
| `inline` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<FlexParts>` | No |  |
| `children` | `MikataContent` | No |  |

### SimpleGrid

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `cols` | `number` | No | Number of equal-width columns |
| `spacing` | `MikataSize \| string` | No | Gap between cells |
| `verticalSpacing` | `MikataSize \| string` | No | Vertical gap (defaults to spacing) |
| `classNames` | `ClassNamesInput<SimpleGridParts>` | No |  |
| `children` | `MikataContent` | No |  |

### Container

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | No |  |
| `fluid` | `boolean` | No |  |
| `children` | `MikataContent` | No |  |

### Center

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `inline` | `boolean` | No | Render as an inline-flex container instead of flex |
| `classNames` | `ClassNamesInput<CenterParts>` | No |  |
| `children` | `MikataContent` | No |  |

### AspectRatio

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `ratio` | `number` | No | Width / height - e.g. 16 / 9 |
| `classNames` | `ClassNamesInput<AspectRatioParts>` | No |  |
| `children` | `MikataContent` | No |  |

### Paper

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `shadow` | `MikataSize` | No | Drop shadow size |
| `radius` | `MikataSize \| 'full'` | No | Border radius size |
| `padding` | `MikataSize \| 'none'` | No | Padding size |
| `withBorder` | `boolean` | No | Render a border |
| `classNames` | `ClassNamesInput<PaperParts>` | No |  |
| `children` | `MikataContent` | No |  |

### Divider

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `orientation` | `'horizontal' \| 'vertical'` | No |  |
| `color` | `string` | No |  |
| `label` | `string` | No |  |
| `labelPosition` | `'left' \| 'center' \| 'right'` | No |  |

### Space

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `size` | `MikataSize` | No | Legacy vertical spacing preset (default: 'md' when `h` and `w` are unset) |
| `h` | `MikataSize \| number \| string` | No | Explicit vertical height (MikataSize token, pixels, or CSS length) |
| `w` | `MikataSize \| number \| string` | No | Explicit horizontal width (MikataSize token, pixels, or CSS length) |

### VisuallyHidden

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `children` | `MikataContent` | No |  |

### AppShell

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `header` | `AppShellSection` | No | Top bar |
| `footer` | `AppShellSection` | No | Bottom bar |
| `navbar` | `AppShellSection` | No | Left sidebar |
| `aside` | `AppShellSection` | No | Right sidebar |
| `children` | `MikataContent` | Yes | Main content |
| `padding` | `MikataSize \| number \| string` | No | Optional padding for the main area (accepts MikataSize tokens xs–xl or CSS lengths) |
| `breakpoint` | `number` | No | Responsive mobile breakpoint in px below which navbar overlays content (default: 768) |
| `classNames` | `ClassNamesInput<AppShellParts>` | No |  |

### ScrollArea

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `'always' \| 'auto' \| 'hover' \| 'scroll'` | No | When the scrollbar shows: `'hover'` (default) while the area is hovered, `'scroll'` while it scrolls, `'auto'` when the content overflows, `'always'` even when it doesn't. |
| `scrollbarSize` | `number` | No | Scrollbar thickness in pixels (default 10). Firefox always uses a thin scrollbar. |
| `direction` | `'vertical' \| 'horizontal' \| 'both'` | No | Which direction to scroll |
| `height` | `string \| number` | No | Height of the viewport (CSS value) |
| `width` | `string \| number` | No | Width of the viewport |
| `offsetScrollbars` | `boolean` | No | Keep space for the scrollbar, so the content doesn't move when one appears |
| `classNames` | `ClassNamesInput<ScrollAreaParts>` | No |  |
| `children` | `MikataContent` | Yes |  |
| `onScrollPositionChange` | `(pos: { x: number; y: number }) => void` | No |  |

## Typography

### Text

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `size` | `MikataSize` | No |  |
| `weight` | `'normal' \| 'medium' \| 'semibold' \| 'bold'` | No |  |
| `color` | `'inherit' \| 'dimmed' \| MikataColor` | No |  |
| `truncate` | `boolean` | No |  |
| `lineClamp` | `number` | No |  |
| `inline` | `boolean` | No |  |
| `component` | `string` | No |  |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

### Title

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `order` | `1 \| 2 \| 3 \| 4 \| 5 \| 6` | No |  |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

### Anchor

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `href` | `string` | No |  |
| `target` | `string` | No |  |
| `underline` | `'always' \| 'hover' \| 'never'` | No |  |
| `color` | `MikataColor` | No |  |
| `size` | `MikataSize` | No |  |
| `children` | `MikataContent` | No |  |

### Kbd

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `size` | `MikataSize` | No |  |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

### Code

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `block` | `boolean` | No | Render as a block-level <pre> instead of inline |
| `color` | `MikataColor` | No | Background/text color palette |
| `children` | `MikataContent` | No |  |

### Mark

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `color` | `MikataColor` | No |  |
| `children` | `MikataContent` | No |  |

### Blockquote

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `color` | `MikataColor` | No | Accent color for the left border and icon |
| `cite` | `string \| Node` | No | Citation text displayed beneath the quote |
| `icon` | `Node` | No | Optional icon rendered on the left |
| `classNames` | `ClassNamesInput<BlockquoteParts>` | No |  |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

### List

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `'ordered' \| 'unordered'` | No | Use an ordered list (`ol`) instead of unordered (`ul`) |
| `icon` | `Node \| (() => Node)` | No | Default icon rendered for each item (replaces the bullet/number) |
| `size` | `MikataSize` | No | Font size |
| `spacing` | `MikataSize` | No | Gap between items |
| `center` | `boolean` | No | Center list items relative to their icon |
| `withPadding` | `boolean` | No | Indent to align with icon-less lists |
| `classNames` | `ClassNamesInput<ListParts>` | No |  |
| `children` | `MikataContent` | No |  |

### ListItem

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `icon` | `Node` | No | Optional icon (Node) shown before the item content, overrides list's icon |
| `children` | `MikataContent` | No |  |

### ThemeIcon

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `variant` | `'filled' \| 'light' \| 'outline' \| 'transparent' \| 'default' \| 'gradient'` | No |  |
| `size` | `MikataSize \| number` | No |  |
| `color` | `MikataColor` | No |  |
| `radius` | `MikataSize \| 'full' \| number` | No |  |
| `children` | `MikataContent` | No |  |

### ColorSwatch

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `color` | `string` | Yes | The color to display (any valid CSS color) |
| `size` | `number` | No | Size in pixels |
| `radius` | `number \| 'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'` | No | Radius - number = pixels, string = CSS token, 'full' = round |
| `withShadow` | `boolean` | No | Add a subtle inset outline around the swatch |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `children` | `MikataContent` | No |  |

## Buttons

### Button

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `variant` | `'filled' \| 'outline' \| 'light' \| 'subtle' \| 'transparent'` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `loading` | `boolean` | No |  |
| `leftIcon` | `Node` | No |  |
| `rightIcon` | `Node` | No |  |
| `fullWidth` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `type` | `'submit' \| 'reset' \| 'button'` | No |  |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `classNames` | `ClassNamesInput<ButtonParts>` | No |  |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

### ActionIcon

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `variant` | `'filled' \| 'outline' \| 'light' \| 'subtle' \| 'transparent'` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `disabled` | `boolean` | No |  |
| `loading` | `boolean` | No |  |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `aria-label` | `string` | No |  |
| `children` | `MikataContent` | No |  |

### CloseButton

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `size` | `MikataSize` | No |  |
| `disabled` | `boolean` | No |  |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `aria-label` | `string` | No |  |

### ButtonGroup

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `orientation` | `'horizontal' \| 'vertical'` | No |  |
| `children` | `MikataContent` | No |  |

### UnstyledButton

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `'button' \| 'submit' \| 'reset'` | No |  |
| `disabled` | `boolean` | No |  |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `children` | `MikataContent` | No |  |
| `as` | `'button' \| 'a' \| 'div' \| 'span'` | No | Render as a different element (e.g. 'a' for links). Default 'button'. |
| `href` | `string` | No | When `as="a"`, the href |

### Burger

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `opened` | `boolean` | No | Whether the menu is open (animates to X) |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `size` | `MikataSize \| number` | No |  |
| `color` | `MikataColor` | No |  |
| `disabled` | `boolean` | No |  |
| `ariaLabel` | `string` | No | Accessible label; falls back to "Toggle menu" |

### CopyButton

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `string` | Yes | String to copy when `copy()` is invoked |
| `timeout` | `number` | No | How long `copied` stays true after a copy, in ms (default 1000) |
| `children` | `(args: CopyButtonRenderArgs) => Node` | Yes | Render-prop: receives `copy` and current `copied` state |
| `onCopy` | `(value: string) => void` | No | Called after each successful copy |

## Feedback

### Loader

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |

### LoadingOverlay

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `visible` | `boolean` | No | Whether the overlay is visible |
| `zIndex` | `number \| string` | No | Z-index override |
| `overlayBlur` | `number` | No | Backdrop blur in pixels (alias for `blur`) |
| `blur` | `number` | No | Backdrop blur in pixels (matches `Overlay.blur`) |
| `opacity` | `number` | No | Backdrop opacity 0–1 (matches `Overlay.opacity`) |
| `color` | `string` | No | Backdrop background color (matches `Overlay.color`) |
| `radius` | `MikataSize` | No | Border radius matching the covered container |
| `loaderProps` | `LoaderProps` | No | Props passed to the Loader |
| `classNames` | `ClassNamesInput<LoadingOverlayParts>` | No |  |

### Alert

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `variant` | `'filled' \| 'light' \| 'outline'` | No |  |
| `color` | `MikataColor` | No |  |
| `title` | `string \| Node` | No |  |
| `icon` | `() => Node` | No |  |
| `closable` | `boolean` | No |  |
| `onClose` | `() => void` | No |  |
| `classNames` | `ClassNamesInput<AlertParts>` | No |  |
| `children` | `MikataContent` | No |  |

### Badge

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `variant` | `'filled' \| 'light' \| 'outline' \| 'dot'` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

### Indicator

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `label` | `string \| number \| Node` | No | Content shown inside the indicator (number, text, or node) |
| `size` | `number` | No | Indicator size in pixels |
| `offset` | `number` | No | Offset from the edge |
| `position` | `\| 'top-start' \| 'top-center' \| 'top-end' \| 'middle-start' \| 'middle-center' \| 'middle-end' \| 'bottom-start' \| 'bottom-center' \| 'bottom-end'` | No | Indicator position |
| `color` | `MikataColor` | No | Color palette |
| `disabled` | `boolean` | No | Hide the indicator; children still render |
| `processing` | `boolean` | No | Animated pulse |
| `inline` | `boolean` | No | Inline (target does not get position: relative; assumes it already does) |
| `radius` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full' \| number` | No | Radius, 'full' for round |
| `classNames` | `ClassNamesInput<IndicatorParts>` | No |  |
| `children` | `MikataContent` | No |  |

### Progress

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `number` | Yes |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `striped` | `boolean` | No |  |
| `animated` | `boolean` | No |  |
| `label` | `string` | No |  |
| `classNames` | `ClassNamesInput<ProgressParts>` | No |  |

### RingProgress

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `size` | `number` | No | Outer diameter in px |
| `thickness` | `number` | No | Ring thickness in px |
| `value` | `number` | No | Single value as shorthand (0-100) for a one-section ring |
| `sections` | `RingProgressSection[]` | No | Multi-section ring. Sum of values should be <= 100 |
| `color` | `MikataColor \| string` | No | Color for single-value mode |
| `rootColor` | `string` | No | Ring color for unfilled portion |
| `roundCaps` | `boolean` | No | Rounded caps on sections |
| `label` | `Node \| string` | No | Label rendered in the center |
| `classNames` | `ClassNamesInput<RingProgressParts>` | No |  |

### Skeleton

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `height` | `string` | No |  |
| `width` | `string` | No |  |
| `radius` | `MikataSize \| 'full'` | No |  |
| `circle` | `boolean` | No |  |
| `visible` | `boolean` | No |  |
| `children` | `Node` | No |  |

### Notification

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string \| Node` | No | Notification title |
| `color` | `MikataColor` | No | Accent color |
| `icon` | `Node` | No | Icon shown on the left |
| `loading` | `boolean` | No | Show loader instead of icon |
| `withCloseButton` | `boolean` | No | Show the close button (default true). Only rendered when `onClose` is set. |
| `withBorder` | `boolean` | No | Draw a 1px border instead of the drop shadow |
| `onClose` | `() => void` | No | Called when close button is clicked |
| `classNames` | `ClassNamesInput<NotificationParts>` | No |  |
| `children` | `MikataContent` | No |  |

## Form Inputs

### Input

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `string` | No | Input type (defaults to 'text') |
| `value` | `string` | No |  |
| `defaultValue` | `string` | No |  |
| `placeholder` | `string` | No |  |
| `size` | `MikataSize` | No |  |
| `disabled` | `boolean` | No |  |
| `required` | `boolean` | No |  |
| `invalid` | `boolean` | No |  |
| `leftSection` | `Node` | No | Optional element shown inside the left of the input |
| `rightSection` | `Node` | No | Optional element shown inside the right of the input |
| `leftSectionWidth` | `number` | No | Width of the left section (px). Defaults to 36. |
| `rightSectionWidth` | `number` | No | Width of the right section (px). Defaults to 36. |
| `leftSectionPointerEvents` | `'auto' \| 'none'` | No | CSS `pointer-events` for the section. Defaults to 'none'; use 'auto' for interactive content such as buttons. |
| `rightSectionPointerEvents` | `'auto' \| 'none'` | No |  |
| `onInput` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `id` | `string` | No | id assigned to the underlying <input> |
| `classNames` | `ClassNamesInput<InputParts>` | No |  |

### TextInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `'text' \| 'email' \| 'search' \| 'tel' \| 'url'` | No | Native input type. Default: `'text'`. Use `PasswordInput` for passwords. |
| `id` | `string` | No |  |
| `name` | `string` | No |  |
| `value` | `string` | No |  |
| `defaultValue` | `string` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `readOnly` | `boolean` | No |  |
| `autoComplete` | `string` | No |  |
| `maxLength` | `number` | No |  |
| `size` | `MikataSize` | No |  |
| `leftSection` | `Node` | No |  |
| `rightSection` | `Node` | No |  |
| `leftSectionWidth` | `string` | No |  |
| `rightSectionWidth` | `string` | No |  |
| `leftSectionPointerEvents` | `'none' \| 'all' \| 'auto'` | No |  |
| `rightSectionPointerEvents` | `'none' \| 'all' \| 'auto'` | No |  |
| `onInput` | `(e: InputEvent & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onBlur` | `(e: FocusEvent & { currentTarget: HTMLInputElement }) => void` | No |  |
| `aria-invalid` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<TextInputParts>` | No |  |

### Textarea

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `string` | No |  |
| `defaultValue` | `string` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `rows` | `number` | No |  |
| `autosize` | `boolean` | No |  |
| `onInput` | `(e: InputEvent & { currentTarget: HTMLTextAreaElement }) => void` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLTextAreaElement }) => void` | No |  |
| `onBlur` | `(e: FocusEvent & { currentTarget: HTMLTextAreaElement }) => void` | No |  |
| `aria-invalid` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<TextareaParts>` | No |  |

### PasswordInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `string` | No |  |
| `defaultValue` | `string` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `onInput` | `(e: InputEvent & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onBlur` | `(e: FocusEvent & { currentTarget: HTMLInputElement }) => void` | No |  |
| `aria-invalid` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<PasswordInputParts>` | No |  |

### NumberInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `number` | No |  |
| `defaultValue` | `number` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `min` | `number` | No |  |
| `max` | `number` | No |  |
| `step` | `number` | No |  |
| `onValueChange` | `(n: number) => void` | No |  |
| `onInput` | `(e: InputEvent & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onBlur` | `(e: FocusEvent & { currentTarget: HTMLInputElement }) => void` | No |  |
| `classNames` | `ClassNamesInput<NumberInputParts>` | No |  |

### PinInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `length` | `number` | No | Number of digits |
| `value` | `string` | No | Controlled value |
| `defaultValue` | `string` | No | Uncontrolled initial value |
| `placeholder` | `string` | No | Placeholder per cell |
| `size` | `MikataSize` | No | Visual size |
| `type` | `'number' \| 'alphanumeric'` | No | Restrict input to digits (default) or allow alpha |
| `mask` | `boolean` | No | Obscure entered characters (for OTP) |
| `disabled` | `boolean` | No | Disable input |
| `error` | `boolean \| string \| (() => boolean \| string \| undefined)` | No | Show inputs as invalid |
| `onChange` | `(value: string) => void` | No | Fires on every change |
| `onComplete` | `(value: string) => void` | No | Fires when all cells are filled |
| `autoFocus` | `boolean` | No | autofocus the first cell |
| `classNames` | `ClassNamesInput<PinInputParts>` | No |  |

### Checkbox

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `checked` | `boolean` | No |  |
| `defaultChecked` | `boolean` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `disabled` | `boolean` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `onBlur` | `(e: FocusEvent & { currentTarget: HTMLInputElement }) => void` | No |  |
| `aria-invalid` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<CheckboxParts>` | No |  |

### CheckboxGroup

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `label` | `string \| Node` | No | Group legend label |
| `description` | `string \| Node` | No | Group helper description |
| `error` | `string \| Node \| boolean \| (() => string \| Node \| boolean \| undefined)` | No | Validation error message or reactive getter |
| `required` | `boolean` | No | Show required asterisk |
| `options` | `CheckboxGroupOption[]` | Yes | Options rendered as Checkboxes |
| `value` | `string[]` | No | Controlled selected values |
| `defaultValue` | `string[]` | No | Uncontrolled initial selected values |
| `onChange` | `(values: string[]) => void` | No | Called when the selected values change |
| `orientation` | `'vertical' \| 'horizontal'` | No | Layout direction (default: 'vertical') |
| `size` | `MikataSize` | No | Shared size for option checkboxes |
| `color` | `MikataColor` | No | Shared color for option checkboxes |
| `disabled` | `boolean` | No | Disable all options in the group |
| `classNames` | `ClassNamesInput<CheckboxGroupParts>` | No |  |

### Radio

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `checked` | `boolean` | No |  |
| `defaultChecked` | `boolean` | No |  |
| `name` | `string` | No |  |
| `value` | `string` | No |  |
| `label` | `string` | No |  |
| `description` | `string` | No |  |
| `error` | `string \| Node \| boolean \| (() => string \| Node \| boolean \| undefined)` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `disabled` | `boolean` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `classNames` | `ClassNamesInput<RadioParts>` | No |  |

### RadioGroup

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | `string` | No | Shared radio input name (auto-generated if omitted) |
| `label` | `string \| Node` | No | Group legend label |
| `description` | `string \| Node` | No | Group helper description |
| `error` | `string \| Node \| boolean \| (() => string \| Node \| boolean \| undefined)` | No | Validation error message or reactive getter |
| `required` | `boolean` | No | Show required asterisk |
| `options` | `RadioGroupOption[]` | Yes | Options rendered as Radios |
| `value` | `string` | No | Controlled selected value |
| `defaultValue` | `string` | No | Uncontrolled initial selected value |
| `onChange` | `(value: string) => void` | No | Called when the selected radio changes |
| `orientation` | `'vertical' \| 'horizontal'` | No | Layout direction (default: 'vertical') |
| `size` | `MikataSize` | No | Shared size for radio items |
| `color` | `MikataColor` | No | Shared color for radio items |
| `disabled` | `boolean` | No | Disable all radio items in the group |
| `classNames` | `ClassNamesInput<RadioGroupParts>` | No |  |

### Switch

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `checked` | `boolean` | No |  |
| `defaultChecked` | `boolean` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string` | No |  |
| `error` | `string \| Node \| boolean \| (() => string \| Node \| boolean \| undefined)` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `disabled` | `boolean` | No |  |
| `onChange` | `(e: Event & { currentTarget: HTMLInputElement }) => void` | No |  |
| `classNames` | `ClassNamesInput<SwitchParts>` | No |  |

### Select

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `data` | `SelectOption[] \| SelectFetcher` | Yes | Static options, or an async loader. While the loader is in flight the `<select>` is disabled and a placeholder ("Loading…") is shown. |
| `value` | `string` | No |  |
| `defaultValue` | `string` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `loadingLabel` | `string` | No | Text shown in the placeholder slot while an async load is in flight. |
| `errorLabel` | `string` | No | Text shown in the placeholder slot if the async loader rejects. Defaults to "Failed to load". The select is re-enabled so the user can interact (e.g. trigger a remount via parent state). |
| `onError` | `(err: unknown) => void` | No | Called when the async loader rejects. Use to log or trigger retry. |
| `onChange` | `(e: Event & { currentTarget: HTMLSelectElement }) => void` | No |  |
| `onBlur` | `(e: FocusEvent & { currentTarget: HTMLSelectElement }) => void` | No |  |
| `classNames` | `ClassNamesInput<SelectParts>` | No |  |

### Autocomplete

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `data` | `string[] \| AutocompleteFetcher` | Yes | List of suggestions, or an async fetcher for remote typeahead. When a fetcher is supplied, input is debounced (300 ms default) and prior in-flight requests are aborted. |
| `value` | `string` | No |  |
| `defaultValue` | `string` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `limit` | `number` | No | Max number of suggestions to show |
| `debounceMs` | `number` | No | Debounce window for async fetchers, ms. Default: 300. |
| `loadingLabel` | `string` | No | Text shown while an async fetch is in flight. Default: 'Loading…'. |
| `onChange` | `(value: string) => void` | No | Fired on every input change |
| `onOptionSubmit` | `(value: string) => void` | No | Fired when user picks a suggestion |
| `classNames` | `ClassNamesInput<AutocompleteParts>` | No |  |

### MultiSelect

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `data` | `(string \| MultiSelectOption)[] \| MultiSelectFetcher` | Yes | Static options list, or an async fetcher for remote typeahead. When a fetcher is supplied, input is debounced (300 ms default) and prior in-flight requests are aborted. |
| `value` | `string[]` | No |  |
| `defaultValue` | `string[]` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `maxValues` | `number` | No | Max number of selections |
| `searchable` | `boolean` | No | Whether to allow searching (filter dropdown by typing) |
| `clearable` | `boolean` | No | Whether the picker can be cleared at once |
| `debounceMs` | `number` | No | Debounce window for async fetchers, ms. Default: 300. |
| `loadingLabel` | `string` | No | Text shown while an async fetch is in flight. |
| `onChange` | `(value: string[]) => void` | No |  |
| `classNames` | `ClassNamesInput<MultiSelectParts>` | No |  |

### TagsInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `string[]` | No |  |
| `defaultValue` | `string[]` | No |  |
| `placeholder` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `splitChars` | `string[]` | No | `KeyboardEvent.key` values that commit a tag. Default: ['Enter', ','] |
| `maxTags` | `number` | No | Max number of tags |
| `allowDuplicates` | `boolean` | No | If true, allow duplicate tags |
| `data` | `string[]` | No | Suggestions shown in dropdown (optional) |
| `onChange` | `(value: string[]) => void` | No |  |
| `classNames` | `ClassNamesInput<TagsInputParts>` | No |  |

### Slider

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `number` | No |  |
| `defaultValue` | `number` | No |  |
| `min` | `number` | No |  |
| `max` | `number` | No |  |
| `step` | `number` | No |  |
| `color` | `MikataColor` | No |  |
| `size` | `MikataSize` | No |  |
| `label` | `string \| ((value: number) => string)` | No |  |
| `disabled` | `boolean` | No |  |
| `onValueChange` | `(n: number) => void` | No |  |
| `classNames` | `ClassNamesInput<SliderParts>` | No |  |

### RangeSlider

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `[number, number]` | No |  |
| `defaultValue` | `[number, number]` | No |  |
| `min` | `number` | No |  |
| `max` | `number` | No |  |
| `step` | `number` | No |  |
| `minRange` | `number` | No | Minimum distance allowed between the two thumbs (same unit as value). Default 0. |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `label` | `string \| ((value: [number, number]) => string)` | No | Optional label shown above the track. If function, receives the selected [low, high]. |
| `disabled` | `boolean` | No |  |
| `onValueChange` | `(value: [number, number]) => void` | No | Fires during drag/keyboard |
| `onValueChangeEnd` | `(value: [number, number]) => void` | No | Fires when drag/input ends |
| `classNames` | `ClassNamesInput<RangeSliderParts>` | No |  |

### Rating

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `number` | No | Controlled current value |
| `defaultValue` | `number` | No | Uncontrolled initial value |
| `count` | `number` | No | Total number of symbols |
| `fractions` | `number` | No | Fractions per symbol (1 = integer, 2 = halves, 4 = quarters) |
| `size` | `MikataSize` | No | Size |
| `color` | `string` | No | Color (accent) |
| `readOnly` | `boolean` | No | Read-only mode |
| `onChange` | `(value: number) => void` | No | Called on select |
| `onHover` | `(value: number) => void` | No | Called on hover change |
| `classNames` | `ClassNamesInput<RatingParts>` | No |  |

### Chip

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `string` | No |  |
| `checked` | `boolean` | No | Checked state at setup; later changes are not tracked. Use `ChipGroup` for controlled selection. |
| `defaultChecked` | `boolean` | No | Uncontrolled initial state |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `variant` | `'outline' \| 'filled' \| 'light'` | No |  |
| `radius` | `MikataSize \| 'full'` | No |  |
| `disabled` | `boolean` | No |  |
| `type` | `'checkbox' \| 'radio'` | No | Input type (single ChipGroup uses 'radio', multi uses 'checkbox') |
| `name` | `string` | No |  |
| `onChange` | `(checked: boolean, value?: string) => void` | No |  |
| `classNames` | `ClassNamesInput<ChipParts>` | No |  |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

### ChipGroup

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `multiple` | `boolean` | No | Allow multiple selections (renders children as checkboxes) |
| `value` | `string \| string[]` | No | Selected value(s). String for single, array for multi. |
| `defaultValue` | `string \| string[]` | No | Uncontrolled initial value |
| `onChange` | `(value: string \| string[]) => void` | No | Called when selection changes |
| `gap` | `MikataSize` | No | Gap between chips |
| `children` | `MikataContent` | No | Chip children |

### Fieldset

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `legend` | `string \| Node` | No | Legend text / node |
| `variant` | `'default' \| 'filled' \| 'unstyled'` | No | Visual variant |
| `disabled` | `boolean` | No | Disable all nested inputs |
| `classNames` | `ClassNamesInput<FieldsetParts>` | No |  |
| `children` | `MikataContent` | No |  |

### FileInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `placeholder` | `string` | No |  |
| `size` | `MikataSize` | No |  |
| `accept` | `string` | No |  |
| `multiple` | `boolean` | No |  |
| `capture` | `boolean \| 'user' \| 'environment'` | No |  |
| `value` | `File \| File[] \| null` | No | Controlled value |
| `onChange` | `(files: File \| File[] \| null) => void` | No | Called when file(s) selected |
| `clearable` | `boolean` | No | Show a clear button when a file is selected |
| `valueComponent` | `(files: File \| File[]) => Node \| string` | No | Custom value formatter |
| `leftSection` | `Node` | No |  |
| `classNames` | `ClassNamesInput<FileInputParts>` | No |  |

### FileButton

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `ref` | `MikataBaseProps['ref']` | No | Receives the hidden file input |
| `children` | `(open: () => void) => Node` | Yes | The trigger button/element. Called with an onClick handler that opens the picker. |
| `onChange` | `(files: File \| File[] \| null) => void` | Yes | Called with selected file(s) |
| `accept` | `string` | No | accept attr: MIME types |
| `multiple` | `boolean` | No | Allow multiple file selection |
| `capture` | `boolean \| 'user' \| 'environment'` | No | Capture (camera etc.) |
| `disabled` | `boolean` | No | Disable input |
| `name` | `string` | No | name attr for form submission |
| `form` | `string` | No | form attr |
| `resetRef` | `{ current: (() => void) \| null }` | No | Receives a function that clears the input. Call it so the same file can trigger onChange again. |

### Dropzone

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `onDrop` | `(files: File[]) => void` | Yes | Called with files that passed validation |
| `onReject` | `(rejections: FileRejection[]) => void` | No | Called with files rejected by `accept`, `maxSize`, or `maxFiles` |
| `accept` | `string[]` | No | Accepted MIME types or file extensions (e.g. ['image/*', '.pdf']) |
| `maxSize` | `number` | No | Maximum file size in bytes |
| `maxFiles` | `number` | No | Maximum number of files allowed per drop |
| `multiple` | `boolean` | No | Allow selecting/dropping multiple files (default: true) |
| `disabled` | `boolean` | No | Disable drag-and-drop and click selection |
| `loading` | `boolean` | No | Show loading state and block interactions |
| `title` | `string` | No | Default prompt title (when `children` is omitted) |
| `description` | `string` | No | Default helper description (when `children` is omitted) |
| `aria-label` | `string` | No | Accessible label for the dropzone button surface |
| `children` | `MikataContent` | No | Optional custom content replacing default icon/title/description |
| `classNames` | `ClassNamesInput<DropzoneParts>` | No |  |

## Dates

### Calendar

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `Date \| null` | No | Controlled selected date (single-select mode). |
| `defaultValue` | `Date \| null` | No | Uncontrolled initial value. |
| `rangeValue` | `[Date \| null, Date \| null]` | No | Selected range, for range mode. Tuple may have null for an in-progress pick. |
| `multipleValue` | `Date[]` | No | Multiple-selection value for multi-select mode. |
| `type` | `'default' \| 'multiple' \| 'range'` | No | Selection mode. |
| `date` | `Date` | No | Controlled month being viewed (first day of that month). |
| `defaultDate` | `Date` | No | Uncontrolled initial viewed month. |
| `minDate` | `Date` | No | Min selectable date (inclusive). |
| `maxDate` | `Date` | No | Max selectable date (inclusive). |
| `excludeDate` | `(date: Date) => boolean` | No | Predicate for disabling arbitrary dates. |
| `locale` | `string` | No | BCP-47 locale for weekday/month labels. Defaults to `navigator.language`. |
| `firstDayOfWeek` | `number` | No | Override the locale's first day of week (0 = Sun, 1 = Mon, …). |
| `onChange` | `(value: Date \| Date[] \| [Date \| null, Date \| null]) => void` | No | Called with the newly selected Date, Date[] (multiple) or [start, end] (range; end is null until the second pick). |
| `onDateChange` | `(date: Date) => void` | No | Called when the viewed month changes. |
| `size` | `MikataSize` | No |  |
| `hideWeekdays` | `boolean` | No | Hide the row of weekday names. |
| `hideOutsideDates` | `boolean` | No | Hide outside-month days. |
| `classNames` | `ClassNamesInput<CalendarParts>` | No |  |

### MonthPicker

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `Date \| null` | No | Controlled selected month (first day of that month). |
| `defaultValue` | `Date \| null` | No |  |
| `date` | `Date` | No | Controlled viewed year. |
| `defaultDate` | `Date` | No |  |
| `minDate` | `Date` | No |  |
| `maxDate` | `Date` | No |  |
| `locale` | `string` | No |  |
| `onChange` | `(value: Date) => void` | No |  |
| `onDateChange` | `(date: Date) => void` | No |  |
| `size` | `MikataSize` | No |  |
| `classNames` | `ClassNamesInput<CalendarParts \| 'month'>` | No |  |

### YearPicker

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `Date \| null` | No |  |
| `defaultValue` | `Date \| null` | No |  |
| `date` | `Date` | No |  |
| `defaultDate` | `Date` | No |  |
| `minDate` | `Date` | No |  |
| `maxDate` | `Date` | No |  |
| `onChange` | `(value: Date) => void` | No |  |
| `onDateChange` | `(date: Date) => void` | No |  |
| `size` | `MikataSize` | No |  |
| `classNames` | `ClassNamesInput<CalendarParts \| 'year'>` | No |  |

### DatePicker

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `'default' \| 'multiple' \| 'range'` | No | Selection mode. |
| `value` | `Date \| Date[] \| [Date \| null, Date \| null] \| null` | No | Controlled value. Shape depends on `type`. |
| `defaultValue` | `Date \| Date[] \| [Date \| null, Date \| null] \| null` | No |  |
| `defaultLevel` | `'day' \| 'month' \| 'year'` | No | Initial drill level. |
| `maxLevel` | `'day' \| 'month' \| 'year'` | No | Max drill level; level button won't climb beyond this. |
| `date` | `Date` | No |  |
| `defaultDate` | `Date` | No |  |
| `minDate` | `Date` | No |  |
| `maxDate` | `Date` | No |  |
| `excludeDate` | `(date: Date) => boolean` | No |  |
| `locale` | `string` | No |  |
| `firstDayOfWeek` | `number` | No |  |
| `onChange` | `(value: Date \| Date[] \| [Date \| null, Date \| null]) => void` | No |  |
| `onDateChange` | `(date: Date) => void` | No |  |
| `onLevelChange` | `(level: 'day' \| 'month' \| 'year') => void` | No |  |
| `size` | `MikataSize` | No |  |
| `hideWeekdays` | `boolean` | No |  |
| `hideOutsideDates` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<CalendarParts>` | No |  |

### DateInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `Date \| null` | No |  |
| `defaultValue` | `Date \| null` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `placeholder` | `string` | No |  |
| `disabled` | `boolean` | No |  |
| `minDate` | `Date` | No |  |
| `maxDate` | `Date` | No |  |
| `excludeDate` | `(d: Date) => boolean` | No |  |
| `locale` | `string` | No |  |
| `firstDayOfWeek` | `number` | No |  |
| `closeOnChange` | `boolean` | No |  |
| `valueFormat` | `Intl.DateTimeFormatOptions` | No | Format for the value shown in the input. Defaults to numeric year and day with a short month name. |
| `clearable` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `onChange` | `(value: Date \| null) => void` | No |  |
| `classNames` | `ClassNamesInput<DateInputParts>` | No |  |

### DatePickerInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `'default' \| 'multiple' \| 'range'` | No | Selection mode. |
| `value` | `Date \| Date[] \| [Date \| null, Date \| null] \| null` | No |  |
| `defaultValue` | `Date \| Date[] \| [Date \| null, Date \| null] \| null` | No |  |
| `firstDayOfWeek` | `number` | No |  |
| `excludeDate` | `(d: Date) => boolean` | No |  |
| `onChange` | `(value: Date \| Date[] \| [Date \| null, Date \| null] \| null) => void` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `placeholder` | `string` | No |  |
| `disabled` | `boolean` | No |  |
| `minDate` | `Date` | No |  |
| `maxDate` | `Date` | No |  |
| `locale` | `string` | No |  |
| `closeOnChange` | `boolean` | No | Close the dropdown after a selection (default true). Multiple and range modes stay open. |
| `valueFormat` | `Intl.DateTimeFormatOptions` | No |  |
| `clearable` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `classNames` | `ClassNamesInput<PickerInputParts>` | No |  |

### MonthPickerInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `Date \| null` | No |  |
| `defaultValue` | `Date \| null` | No |  |
| `onChange` | `(value: Date \| null) => void` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `placeholder` | `string` | No |  |
| `disabled` | `boolean` | No |  |
| `minDate` | `Date` | No |  |
| `maxDate` | `Date` | No |  |
| `locale` | `string` | No |  |
| `closeOnChange` | `boolean` | No | Close the dropdown after a selection (default true). Multiple and range modes stay open. |
| `valueFormat` | `Intl.DateTimeFormatOptions` | No |  |
| `clearable` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `classNames` | `ClassNamesInput<PickerInputParts>` | No |  |

### YearPickerInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `Date \| null` | No |  |
| `defaultValue` | `Date \| null` | No |  |
| `onChange` | `(value: Date \| null) => void` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `placeholder` | `string` | No |  |
| `disabled` | `boolean` | No |  |
| `minDate` | `Date` | No |  |
| `maxDate` | `Date` | No |  |
| `locale` | `string` | No |  |
| `closeOnChange` | `boolean` | No | Close the dropdown after a selection (default true). Multiple and range modes stay open. |
| `valueFormat` | `Intl.DateTimeFormatOptions` | No |  |
| `clearable` | `boolean` | No |  |
| `size` | `MikataSize` | No |  |
| `classNames` | `ClassNamesInput<PickerInputParts>` | No |  |

### TimeInput

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `value` | `string` | No | Controlled value, `HH:MM` or `HH:MM:SS`. |
| `defaultValue` | `string` | No |  |
| `label` | `string \| Node` | No |  |
| `description` | `string \| Node` | No |  |
| `error` | `string \| Node \| (() => string \| Node \| null \| undefined)` | No |  |
| `required` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `withSeconds` | `boolean` | No | Include a seconds field. |
| `step` | `number` | No | Step increment in seconds. Passed to the native input. |
| `min` | `string` | No | Min value (`HH:MM[:SS]`). |
| `max` | `string` | No | Max value (`HH:MM[:SS]`). |
| `size` | `MikataSize` | No |  |
| `onChange` | `(value: string) => void` | No |  |
| `classNames` | `ClassNamesInput<TimeInputParts>` | No |  |

## Virtualization

### VirtualList

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `data` | `T[]` | Yes | Data items to render. Read once at setup; later changes are not picked up. |
| `itemSize` | `number \| ((index: number) => number)` | Yes | Fixed item size in pixels, or a function (index) => size. |
| `renderItem` | `(item: T, index: number) => Node` | Yes | Render function for each visible item. |
| `overscan` | `number` | No | Number of extra items rendered above/below the visible range. |
| `size` | `number` | No | Explicit pixel height/width for the scroll container. |
| `orientation` | `'vertical' \| 'horizontal'` | No | Scroll direction. |
| `classNames` | `ClassNamesInput<VirtualListParts>` | No |  |

## Data Display

### Card

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `shadow` | `MikataSize \| 'none'` | No |  |
| `padding` | `MikataSize \| 'none'` | No |  |
| `radius` | `MikataSize \| 'full'` | No |  |
| `withBorder` | `boolean` | No |  |
| `interactive` | `boolean` | No | Enable interactive hover elevation and pointer/keyboard focus styles |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `classNames` | `ClassNamesInput<CardParts>` | No |  |
| `children` | `MikataContent` | No |  |
| `header` | `Node \| string` | No |  |
| `footer` | `Node \| string` | No |  |

### CardSection

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `withBorder` | `boolean` | No | Add top and/or bottom subtle border separating the section |
| `inheritPadding` | `boolean` | No | Inherit the parent Card's horizontal padding inside the full-bleed band |
| `children` | `MikataContent` | No |  |

### EmptyState

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `icon` | `Node` | No | Optional icon or illustration rendered above the title |
| `title` | `string \| Node` | No | Primary heading explaining the empty state |
| `description` | `string \| Node` | No | Supporting explanation or guidance |
| `action` | `Node \| (() => Node)` | No | Optional primary/secondary action controls |
| `size` | `MikataSize` | No | Visual padding & typography scale (default: 'md') |
| `variant` | `'default' \| 'subtle' \| 'bordered'` | No | Surface variant (default: 'default') |
| `classNames` | `ClassNamesInput<EmptyStateParts>` | No |  |

### Table

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `columns` | `TableColumn<T>[]` | Yes |  |
| `data` | `T[]` | Yes | Row records (supports reactive getters via JSX compilation) |
| `caption` | `string` | No | Accessible table caption |
| `striped` | `boolean` | No |  |
| `highlightOnHover` | `boolean` | No |  |
| `withBorder` | `boolean` | No |  |
| `withColumnBorders` | `boolean` | No |  |
| `stickyHeader` | `boolean` | No | Keep header row stuck to top while scrolling vertically |
| `loading` | `boolean` | No | Show skeleton placeholder rows while loading |
| `loadingRows` | `number` | No | Number of skeleton rows shown when loading (default: 4) |
| `emptyState` | `Node \| string` | No | Custom empty-state content rendered when data is empty and not loading |
| `sortBy` | `string \| null` | No | Controlled active sort column key |
| `sortDirection` | `'asc' \| 'desc'` | No | Controlled sort direction (default: 'asc') |
| `onSortChange` | `(key: string, direction: SortDirection) => void` | No | Called when a sortable header is clicked |
| `selectable` | `boolean` | No | Enable row selection checkboxes |
| `getRowKey` | `(row: T, index: number) => string \| number` | No | Extract a stable key for each row (defaults to `row.id ?? index`) |
| `selectedKeys` | `(string \| number)[]` | No | Controlled selected row keys |
| `onSelectionChange` | `(keys: (string \| number)[]) => void` | No | Called when row selection changes |
| `size` | `MikataSize` | No |  |
| `classNames` | `ClassNamesInput<TableParts>` | No |  |
| `onRowClick` | `(row: T, index: number) => void` | No |  |

### Avatar

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `src` | `string` | No |  |
| `alt` | `string` | No |  |
| `name` | `string` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `variant` | `'filled' \| 'light' \| 'outline'` | No |  |
| `radius` | `MikataSize \| 'full'` | No |  |
| `classNames` | `ClassNamesInput<AvatarParts>` | No |  |

### AvatarGroup

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `children` | `MikataContent` | Yes |  |
| `spacing` | `MikataSize` | No |  |

### Accordion

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `items` | `AccordionItem[]` | Yes |  |
| `defaultValue` | `string \| string[]` | No |  |
| `multiple` | `boolean` | No |  |
| `variant` | `'default' \| 'contained' \| 'separated'` | No |  |
| `size` | `MikataSize` | No |  |
| `chevronPosition` | `'left' \| 'right'` | No |  |
| `classNames` | `ClassNamesInput<AccordionParts>` | No |  |
| `onChange` | `(value: string[]) => void` | No |  |

### Image

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `src` | `string` | No | Image source URL |
| `alt` | `string` | No | Alt text (required for a11y) |
| `width` | `number \| string` | No | Width (CSS) |
| `height` | `number \| string` | No | Height (CSS) |
| `fit` | `'cover' \| 'contain' \| 'fill' \| 'none' \| 'scale-down'` | No | object-fit |
| `radius` | `MikataSize \| 'full' \| number` | No | Border radius |
| `fallback` | `Node` | No | Node shown when src is missing or fails to load |
| `classNames` | `ClassNamesInput<ImageParts>` | No |  |

### BackgroundImage

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `src` | `string` | Yes |  |
| `radius` | `MikataSize \| 'full' \| number` | No |  |
| `children` | `MikataContent` | No |  |

### Highlight

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `children` | `string` | Yes | Text to display (highlighted portions replaced automatically) |
| `highlight` | `string \| string[]` | Yes | Substring or substrings to highlight (case-insensitive) |
| `color` | `MikataColor` | No | Mark color |

### Spoiler

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `maxHeight` | `number` | No | Max height shown when collapsed |
| `showLabel` | `string` | No | Label for expand control |
| `hideLabel` | `string` | No | Label for collapse control |
| `classNames` | `ClassNamesInput<SpoilerParts>` | No |  |
| `children` | `MikataContent` | Yes |  |

### Timeline

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `items` | `TimelineItem[]` | Yes | Items to show |
| `active` | `number` | No | Index of the most recently active item (all items up to and including this are styled active) |
| `align` | `'left' \| 'right'` | No | Line alignment |
| `bulletSize` | `number` | No | Bullet size (px) |
| `lineWidth` | `number` | No | Line width (px) |
| `color` | `MikataColor` | No | Active color |
| `reverseActive` | `boolean` | No | Reverse the fill direction |
| `classNames` | `ClassNamesInput<TimelineParts>` | No |  |

### Tree

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `data` | `TreeNode[]` | Yes |  |
| `defaultExpanded` | `string[]` | No | Initially expanded node values |
| `onSelect` | `(value: string, node: TreeNode) => void` | No | Called when any node is clicked or activated with Enter/Space; parent nodes also toggle |
| `selected` | `string` | No | Selected node value (highlighted). Applied at initial render; later changes are not tracked. |
| `classNames` | `ClassNamesInput<TreeParts>` | No |  |

## Navigation

### Tabs

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `items` | `TabItem[]` | Yes |  |
| `defaultValue` | `string` | No |  |
| `value` | `string` | No |  |
| `variant` | `'default' \| 'outline' \| 'pills'` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `orientation` | `'horizontal' \| 'vertical'` | No |  |
| `onChange` | `(value: string) => void` | No |  |
| `classNames` | `ClassNamesInput<TabsParts>` | No |  |

### Menu

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `target` | `Node \| (() => Node)` | Yes | A factory lets hydration claim the button inside its target wrapper. |
| `items` | `MenuItemDef[]` | Yes |  |
| `size` | `MikataSize` | No |  |
| `position` | `'bottom-start' \| 'bottom-end' \| 'bottom' \| 'top-start' \| 'top-end' \| 'top'` | No |  |
| `closeOnItemClick` | `boolean` | No |  |
| `classNames` | `ClassNamesInput<MenuParts>` | No |  |

### Pagination

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `total` | `number` | Yes |  |
| `value` | `number` | No |  |
| `defaultValue` | `number` | No |  |
| `siblings` | `number` | No |  |
| `boundaries` | `number` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `onChange` | `(page: number) => void` | No |  |
| `classNames` | `ClassNamesInput<PaginationParts>` | No |  |

### SegmentedControl

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `data` | `(string \| SegmentedControlItem)[]` | Yes |  |
| `ariaLabel` | `string` | No |  |
| `aria-label` | `string` | No |  |
| `value` | `string` | No |  |
| `defaultValue` | `string` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `fullWidth` | `boolean` | No |  |
| `onChange` | `(value: string) => void` | No |  |
| `classNames` | `ClassNamesInput<SegmentedControlParts>` | No |  |

### Breadcrumb

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `items` | `BreadcrumbItem[]` | Yes |  |
| `separator` | `string` | No |  |
| `size` | `MikataSize` | No |  |
| `classNames` | `ClassNamesInput<BreadcrumbParts>` | No |  |

### NavLink

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `label` | `string \| Node` | Yes |  |
| `description` | `string \| Node` | No |  |
| `icon` | `Node` | No |  |
| `active` | `boolean` | No |  |
| `disabled` | `boolean` | No |  |
| `variant` | `'light' \| 'filled' \| 'subtle'` | No |  |
| `color` | `MikataColor` | No |  |
| `href` | `string` | No |  |
| `onClick` | `(e: MouseEvent) => void` | No |  |
| `opened` | `boolean` | No |  |
| `defaultOpened` | `boolean` | No |  |
| `children` | `MikataContent` | No |  |
| `classNames` | `ClassNamesInput<NavLinkParts>` | No |  |

### Stepper

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `steps` | `StepperStep[]` | Yes |  |
| `active` | `number` | Yes | Active step index |
| `onStepClick` | `(index: number) => void` | No | Called with the step index when a step is clicked |
| `allowStepClick` | `boolean` | No | Make steps clickable (default true). Has no effect without `onStepClick`. |
| `orientation` | `'horizontal' \| 'vertical'` | No |  |
| `size` | `MikataSize` | No |  |
| `color` | `MikataColor` | No |  |
| `completedContent` | `MikataContent` | No | Content to show after the last step is complete |
| `classNames` | `ClassNamesInput<StepperParts>` | No |  |

## Overlays

### Overlay

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `color` | `string` | No | Backdrop color (any CSS color). Default `#000`. |
| `opacity` | `number` | No | Opacity 0–1. Default 0.6. |
| `blur` | `number` | No | Gaussian blur, in px, applied to the backdrop's backdrop-filter. Default 0. |
| `fixed` | `boolean` | No | Position. `absolute` inside the nearest positioned ancestor, `fixed` covers the viewport. Default `absolute`. |
| `zIndex` | `number \| string` | No | Custom z-index. Default `var(--mkt-z-overlay)`. |
| `radius` | `number \| string` | No | Border radius (px or CSS) applied to the overlay |
| `children` | `MikataContent` | No | Optional content rendered on top of the dim layer (centered) |
| `onClick` | `(e: MouseEvent) => void` | No | Click handler on the overlay itself (often used to close) |

### Tooltip

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `label` | `string` | Yes | Tooltip text content |
| `position` | `'top' \| 'bottom' \| 'left' \| 'right'` | No | Placement relative to trigger element |
| `delay` | `number` | No | Delay before showing tooltip in ms |
| `disabled` | `boolean` | No | Whether the tooltip is disabled |
| `children` | `MikataContent` | Yes | The trigger element |

### Popover

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `position` | `'top' \| 'bottom' \| 'left' \| 'right'` | No | Placement of the dropdown relative to the trigger |
| `opened` | `boolean` | No | Controlled open state. The dropdown is shown when omitted. |
| `onClose` | `() => void` | No | Called when the popover should close |
| `withArrow` | `boolean` | No | Show an arrow pointing to the trigger |
| `closeOnClickOutside` | `boolean` | No | Close when clicking outside the popover. Requires `onClose`. |
| `closeOnEscape` | `boolean` | No | Close when pressing Escape. Requires `onClose`. |
| `classNames` | `Partial<Record<PopoverParts, string>>` | No | Class names for individual parts |
| `target` | `Node \| (() => Node)` | Yes | The trigger element |
| `children` | `MikataContent` | Yes | Dropdown content |

### HoverCard

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `position` | `'top' \| 'bottom' \| 'left' \| 'right'` | No | Dropdown placement relative to target |
| `openDelay` | `number` | No | Delay before show (ms) |
| `closeDelay` | `number` | No | Delay before close (ms) |
| `withArrow` | `boolean` | No | Show arrow pointing at trigger |
| `target` | `Node \| (() => Node)` | Yes | Trigger element |
| `children` | `MikataContent` | Yes | Dropdown content |
| `classNames` | `ClassNamesInput<HoverCardParts>` | No |  |

### Modal

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string \| Node` | No | Dialog title shown in the header |
| `footer` | `Node` | No | Optional footer action bar |
| `role` | `'dialog' \| 'alertdialog'` | No | ARIA dialog role (default: 'dialog') |
| `ariaDescribedBy` | `string` | No | ID of the element describing the dialog |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'` | No | Width preset for the modal content |
| `centered` | `boolean` | No | Vertically center the modal |
| `closeOnClickOutside` | `boolean` | No | Close when clicking the overlay backdrop |
| `closeOnEscape` | `boolean` | No | Close when pressing Escape |
| `onClose` | `() => void` | Yes | Called when the modal should close |
| `withCloseButton` | `boolean` | No | Show the close button in the header |
| `classNames` | `Partial<Record<ModalParts, string>>` | No | Class names for individual parts |
| `children` | `MikataContent` | Yes | Modal body content: text, nodes, or a mix |

### ConfirmModal

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string \| Node` | Yes | Dialog title shown in the header |
| `description` | `string \| Node` | No | Supporting message describing the action and consequences |
| `children` | `MikataContent` | No | Optional extra body content rendered below description: text, nodes, or a mix |
| `intent` | `'default' \| 'danger' \| 'warning'` | No | Semantic severity controlling icon & confirm button color (default: 'default') |
| `icon` | `Node` | No | Custom icon node shown beside the description |
| `confirmLabel` | `string` | No | Confirm button label (default: 'Confirm') |
| `cancelLabel` | `string` | No | Cancel button label (default: 'Cancel') |
| `loading` | `boolean` | No | External loading state on confirm button |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'` | No | Modal size preset (default: 'sm') |
| `centered` | `boolean` | No | Vertically center the modal (default: true) |
| `closeOnClickOutside` | `boolean` | No | Close on backdrop click (defaults to true for 'default', false for 'danger'/'warning') |
| `closeOnEscape` | `boolean` | No | Close on Escape key (default: true) |
| `onConfirm` | `() => void \| Promise<void>` | Yes | Called when the user confirms; may return a Promise to auto-show loading |
| `onCancel` | `() => void` | Yes | Called when the user cancels or dismisses the dialog |
| `classNames` | `Partial<Record<ConfirmModalParts, string>>` | No |  |

### Spotlight

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `actions` | `SpotlightAction[] \| (() => SpotlightAction[])` | Yes | Action items to search and execute |
| `opened` | `boolean` | No | Controlled open state (alternative to `controller`) |
| `onClose` | `() => void` | No | Called when spotlight requests closing |
| `controller` | `SpotlightController` | No | Imperative controller created by `createSpotlight()` |
| `shortcut` | `string \| string[] \| false` | No | Global hotkey(s) to toggle spotlight (default: 'mod+k'). Set `false` to disable. |
| `placeholder` | `string` | No | Search input placeholder |
| `nothingFound` | `string` | No | Message shown when no actions match |
| `highlightQuery` | `boolean` | No | Highlight matching query substring in labels (default: true) |
| `maxHeight` | `string` | No | Max visible height of the results list (default: '22rem') |
| `limit` | `number` | No | Max results rendered (default: 50) |
| `onQueryChange` | `(query: string) => void` | No | Called whenever the search query changes |
| `classNames` | `ClassNamesInput<SpotlightParts>` | No |  |

### Drawer

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string \| Node` | No | Drawer title shown in the header |
| `footer` | `Node` | No | Optional sticky footer bar |
| `position` | `'left' \| 'right' \| 'start' \| 'end' \| 'top' \| 'bottom'` | No | Edge of the screen the drawer slides in from |
| `size` | `string` | No | CSS width (left/right) or height (top/bottom) |
| `closeOnClickOutside` | `boolean` | No | Close when clicking the overlay backdrop |
| `closeOnEscape` | `boolean` | No | Close when pressing Escape |
| `onClose` | `() => void` | Yes | Called when the drawer should close |
| `withCloseButton` | `boolean` | No | Show the close button in the header |
| `classNames` | `Partial<Record<DrawerParts, string>>` | No | Class names for individual parts |
| `children` | `MikataContent` | Yes | Drawer body content: text, nodes, or a mix |

### Affix

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `position` | `{ top?: number \| string; right?: number \| string; bottom?: number \| string; left?: number \| string; }` | No |  |
| `zIndex` | `number` | No | Z-index (defaults to --mkt-z-sticky) |
| `children` | `MikataContent` | No | Text, nodes, or a mix |

## Behavior

### Collapse

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `in` | `boolean \| (() => boolean)` | No | Whether the panel is open. May be a reactive getter for reactive updates. |
| `duration` | `number` | No | Animation duration in ms (default 200) |
| `timing` | `string` | No | Timing function |
| `onTransitionEnd` | `() => void` | No | Called when the open or close animation completes |
| `children` | `MikataContent` | Yes |  |
