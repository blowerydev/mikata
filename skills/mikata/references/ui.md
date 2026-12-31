# Mikata — UI Guides, Theming & Utilities

> @mikata/ui setup, tokens/theming, component categories, and reactive/DOM utilities (create*, on*, use*).

## @mikata/ui

`@mikata/ui` is the component layer for Mikata apps: accessible primitives, form controls, layout helpers, overlays, data display widgets, and theme tokens that share the same prop conventions.

### Setup

Import the stylesheet once, then wrap app UI in `ThemeProvider` when you want scoped theme values, component defaults, or direction.

```tsx
import { ThemeProvider, Button, TextInput } from '@mikata/ui';
import '@mikata/ui/styles.css';

export function App() {
  return (
    <ThemeProvider>
      <TextInput label="Email" type="email" />
      <Button color="primary">Sign up</Button>
    </ThemeProvider>
  );
}
```

### Whole-document theme

Use `applyThemeToDocument()` at app bootstrap when `html` and `body` need the same color-scheme tokens as the component tree. This is the usual choice for SSR and SSG apps to avoid a first-paint mismatch.

```ts
import { applyThemeToDocument } from '@mikata/ui';
import { signal } from 'mikata';

const [scheme, setScheme] = signal<'light' | 'dark' | 'auto'>('auto');

applyThemeToDocument({ scheme });
```

### Component groups

The UI docs are grouped by workflow rather than alphabetically. Category pages such as [Inputs](https://blowerydev.github.io/mikata/ui/inputs.md) and [Actions](https://blowerydev.github.io/mikata/ui/actions.md) show visual preview cards, comparison tables, and shared patterns, with every component linking to its own interactive playground and props page under [All components](https://blowerydev.github.io/mikata/ui/components.md).

#### [Layout](https://blowerydev.github.io/mikata/ui/layout.md)

Structure pages and align content.

[`Box`](https://blowerydev.github.io/mikata/ui/components/box.md), [`Stack`](https://blowerydev.github.io/mikata/ui/components/stack.md), [`Group`](https://blowerydev.github.io/mikata/ui/components/group.md), [`Grid`](https://blowerydev.github.io/mikata/ui/components/grid.md), [`Flex`](https://blowerydev.github.io/mikata/ui/components/flex.md), [`AppShell`](https://blowerydev.github.io/mikata/ui/components/app-shell.md)

#### [Inputs](https://blowerydev.github.io/mikata/ui/inputs.md)

Collect and validate user input.

[`TextInput`](https://blowerydev.github.io/mikata/ui/components/text-input.md), [`Select`](https://blowerydev.github.io/mikata/ui/components/select.md), [`Checkbox`](https://blowerydev.github.io/mikata/ui/components/checkbox.md), [`Slider`](https://blowerydev.github.io/mikata/ui/components/slider.md), [`DateInput`](https://blowerydev.github.io/mikata/ui/components/date-input.md)

#### [Feedback](https://blowerydev.github.io/mikata/ui/feedback.md)

Show status, progress, and short-lived messages.

[`Alert`](https://blowerydev.github.io/mikata/ui/components/alert.md), [`Badge`](https://blowerydev.github.io/mikata/ui/components/badge.md), [`Loader`](https://blowerydev.github.io/mikata/ui/components/loader.md), [`Progress`](https://blowerydev.github.io/mikata/ui/components/progress.md), [`Notification`](https://blowerydev.github.io/mikata/ui/components/notification.md)

#### [Data display](https://blowerydev.github.io/mikata/ui/data-display.md)

Present records, media, and dense content.

[`Table`](https://blowerydev.github.io/mikata/ui/components/table.md), [`Card`](https://blowerydev.github.io/mikata/ui/components/card.md), [`Avatar`](https://blowerydev.github.io/mikata/ui/components/avatar.md), [`Accordion`](https://blowerydev.github.io/mikata/ui/components/accordion.md), [`VirtualList`](https://blowerydev.github.io/mikata/ui/components/virtual-list.md)

#### [Navigation](https://blowerydev.github.io/mikata/ui/navigation.md)

Move between views and local panels.

[`Tabs`](https://blowerydev.github.io/mikata/ui/components/tabs.md), [`Menu`](https://blowerydev.github.io/mikata/ui/components/menu.md), [`Pagination`](https://blowerydev.github.io/mikata/ui/components/pagination.md), [`Breadcrumb`](https://blowerydev.github.io/mikata/ui/components/breadcrumb.md), [`Stepper`](https://blowerydev.github.io/mikata/ui/components/stepper.md)

#### [Overlays](https://blowerydev.github.io/mikata/ui/overlays.md)

Layer contextual content above the page.

[`Modal`](https://blowerydev.github.io/mikata/ui/components/modal.md), [`Drawer`](https://blowerydev.github.io/mikata/ui/components/drawer.md), [`Popover`](https://blowerydev.github.io/mikata/ui/components/popover.md), [`Tooltip`](https://blowerydev.github.io/mikata/ui/components/tooltip.md), [`HoverCard`](https://blowerydev.github.io/mikata/ui/components/hover-card.md)

#### [Actions](https://blowerydev.github.io/mikata/ui/actions.md)

Trigger actions at different emphasis levels.

[`Button`](https://blowerydev.github.io/mikata/ui/components/button.md), [`ActionIcon`](https://blowerydev.github.io/mikata/ui/components/action-icon.md), [`CloseButton`](https://blowerydev.github.io/mikata/ui/components/close-button.md), [`ButtonGroup`](https://blowerydev.github.io/mikata/ui/components/button-group.md)

#### [Typography](https://blowerydev.github.io/mikata/ui/typography.md)

Display headings, prose, code, shortcuts, and swatches.

[`Text`](https://blowerydev.github.io/mikata/ui/components/text.md), [`Title`](https://blowerydev.github.io/mikata/ui/components/title.md), [`Anchor`](https://blowerydev.github.io/mikata/ui/components/anchor.md), [`Code`](https://blowerydev.github.io/mikata/ui/components/code.md), [`Kbd`](https://blowerydev.github.io/mikata/ui/components/kbd.md), [`ThemeIcon`](https://blowerydev.github.io/mikata/ui/components/theme-icon.md), [`ColorSwatch`](https://blowerydev.github.io/mikata/ui/components/color-swatch.md)

#### [Theming](https://blowerydev.github.io/mikata/ui/theming.md)

Configure tokens, schemes, direction, and defaults.

[`ThemeProvider`](https://blowerydev.github.io/mikata/ui/theming.md), [`createTheme`](https://blowerydev.github.io/mikata/ui/theming.md), [`applyThemeToDocument`](https://blowerydev.github.io/mikata/ui/theming.md)

### Component page pattern

Component pages should keep examples, playground controls, and props reference separate. Playground demos render the component in a preview area with prop controls in a right-side panel on desktop, then stack the controls below the preview on smaller screens.

---

## Theming

The UI package is token-driven. `ThemeProvider` scopes theme variables to a subtree, while `applyThemeToDocument()` writes the same variables to `html` for whole-page apps.

### Live theme playground

Switch `primaryColor`, `defaultRadius`, and `direction` to preview scoped token updates on real `@mikata/ui` components.

```tsx
createTheme({  })
```

### Theme provider

Use `createTheme()` for structured overrides. Component defaults are read by components such as `Button`, `Alert`, and `TextInput` through the provider.

```tsx
import { ThemeProvider, createTheme, Button } from '@mikata/ui';
import '@mikata/ui/styles.css';

const theme = createTheme({
  primaryColor: 'teal',
  defaultRadius: 'md',
  components: {
    Button: { variant: 'light' },
  },
});

<ThemeProvider theme={theme} colorScheme="auto" direction="ltr">
  <Button>Save</Button>
</ThemeProvider>
```

### Document theme

Use document theming before mounting or hydrating when page chrome needs the same light or dark tokens as the component tree.

```ts
import { applyThemeToDocument } from '@mikata/ui';

applyThemeToDocument({
  scheme: 'auto',
  theme: {
    primaryColor: 'blue',
    other: { 'radius-sm': '0.375rem' },
  },
});
```

### Core options

| Option | Use |
| --- | --- |
| `colorScheme` | `'light'`, `'dark'`, or `'auto'`. |
| `direction` | Sets `'ltr'` or `'rtl'` and flows into logical components. |
| `primaryColor` | Names the palette used by primary components. |
| `components` | Sets per-component default props. |
| `cssVariablesResolver` | Injects custom variables from the active theme and scheme. |

### Custom palettes

Custom palettes contain ten shades. Colored components can use a custom palette by name anywhere a `MikataColor` is accepted.

```ts
const theme = createTheme({
  colors: {
    brand: [
      '#eef8ff', '#d9efff', '#b9e1ff', '#8dccff', '#5eb5fb',
      '#389fed', '#2289d6', '#1972b4', '#185f94', '#174f7a',
    ],
  },
  primaryColor: 'brand',
});
```

### Where next

- [Actions](https://blowerydev.github.io/mikata/ui/actions.md) shows color, variant, size, and component defaults on action controls.
- [i18n](https://blowerydev.github.io/mikata/state/i18n.md) covers translating user-facing UI labels.

---

## Layout

Layout components provide predictable spacing, alignment, page width, shells, and scroll containers. They do not own application state; use them to make repeated layouts consistent.

### Component gallery

Stack

→

Arranges children vertically with token-based spacing and alignment.

Group

→

Arranges children horizontally in a wrapping flex row with consistent gaps.

Flex

→

Low-level flexbox container exposing direction, wrap, align, justify, and gap.

Center

→

Centers a child horizontally and vertically inside its container.

Space

→

Explicit horizontal or vertical spacer using theme spacing tokens.

Container

→

Centers page content horizontally and constrains maximum reading width.

Grid

→

Responsive 12-column CSS grid container paired with GridCol column spans.

SimpleGrid

→

Equal-width multi-column CSS grid for cards, galleries, and dashboards.

AppShell

→

Responsive application frame with header, navbar, aside, footer, and main slots.

Paper

→

Themed surface container with optional border, shadow, radius, and padding.

Divider

→

Horizontal or vertical separator rule with optional inline label.

ScrollArea

→

Constrained scrollable region with clean themed scrollbars.

AspectRatio

→

Locks media, embeds, or cards to a consistent width-to-height ratio.

Box

→

Polymorphic layout primitive for spacing, display, and themed container styling.

VisuallyHidden

→

Hides content visually while keeping it accessible to screen readers.

### Composition

```tsx
import { Container, Stack, Group, Paper, Divider, Text } from '@mikata/ui';

<Container size="lg">
  <Stack gap="lg">
    <Group justify="space-between" align="center">
      <h1>Projects</h1>
      <button>New project</button>
    </Group>

    <Paper withBorder padding="md">
      <Text>Project activity</Text>
    </Paper>

    <Divider />
  </Stack>
</Container>
```

### App shell

`AppShell` reserves areas for header, navbar, aside, footer, and main content. Collapse sections from your own state when building responsive dashboards.

```tsx
import { AppShell, ScrollArea } from '@mikata/ui';

<AppShell
  header={{ size: 56, children: <TopNav /> }}
  navbar={{ size: 260, children: <ScrollArea><Sidebar /></ScrollArea> }}
  padding="lg"
>
  <Dashboard />
</AppShell>
```

### Common props

| Prop | Components | Use |
| --- | --- | --- |
| `gap` | `Stack`, `Group`, `Grid` | Applies token-based spacing between children. |
| `align` / `justify` | `Stack`, `Group`, `Flex` | Maps to CSS flex alignment values. |
| `classNames` | Components with internal parts. | Targets stable slots for local styling. |

### Where next

- [Data display](https://blowerydev.github.io/mikata/ui/data-display.md) covers the content blocks commonly placed inside layouts.
- [Navigation](https://blowerydev.github.io/mikata/ui/navigation.md) covers the controls often placed in shells.

---

## Inputs

Input components follow native form semantics while adding labels, descriptions, errors, sizing, and themed styling. Click any preview card below to open that component's interactive playground and generated props reference.

### Component gallery

#### Text and numbers

Single-line, multi-line, masked password, numeric, PIN, and bare input primitives.

TextInput

→

Single-line text field with label, description, validation error, and left/right sections.

Textarea

→

Multi-line text input with configurable rows, optional auto-resize, and validation wrapper.

PasswordInput

→

Masked password field with an accessible built-in show/hide visibility toggle.

NumberInput

→

Numeric text field with min/max clamping, step precision, and increment/decrement controls.

PinInput

→

Segmented single-character boxes with auto-advance and paste support for OTPs and PINs.

Input

→

Low-level styled input primitive without label/error wrapper for custom field layouts.

Fieldset

→

Semantic HTML fieldset wrapper with legend and bordered or filled framing.

#### Choices

Boolean toggles, single/multi selection, suggestions, free-form tags, chips, and star ratings.

Select

→

Pick a single option from a dropdown list with optional search and clear support.

Autocomplete

→

Free-text input with live filtered suggestions so users can pick or type a custom value.

MultiSelect

→

Select multiple predefined options rendered as removable pills with search filtering.

TagsInput

→

Enter and manage multiple free-form strings or suggestions as removable tag pills.

Checkbox

→

Boolean checkbox control supporting indeterminate state and multi-choice CheckboxGroup.

Radio

→

Single-choice radio button paired with RadioGroup for mutually exclusive options.

Switch

→

Instant on/off toggle switch best suited for settings that take effect immediately.

Chip

→

Selectable pill toggle for compact filter bars, paired with ChipGroup.

Rating

→

Interactive star rating selector with configurable count, fractions, and read-only mode.

#### Ranges and files

Continuous/stepped sliders and file upload controls.

Slider

→

Single-thumb range slider for continuous or stepped numeric selection.

RangeSlider

→

Dual-thumb slider for choosing a minimum and maximum numeric interval.

FileInput

→

Form-wrapped file picker styled like TextInput with clearable selected file names.

FileButton

→

Headless file-picker trigger that lets any Button or ActionIcon open the OS file dialog.

Dropzone

→

Drag-and-drop and click-to-browse file upload area with MIME type and size validation.

#### Dates and time

Inline calendars, typeable date fields, popover pickers, and time inputs.

DateInput

→

Typeable date field with parsing and an attached calendar popover.

DatePickerInput

→

Popover date trigger paired with Calendar, alongside MonthPickerInput and YearPickerInput.

DatePicker

→

Inline date selection widget for single dates, ranges, or multiple dates.

Calendar

→

Interactive multi-level calendar view for browsing days, months, and years.

MonthPicker

→

Inline month selector supporting single, multiple, or range selection.

YearPicker

→

Inline decade/year grid selector supporting single, multiple, or range selection.

TimeInput

→

Native time-of-day input wrapped with Mikata labels, sizing, and validation.

### Which input should I use?

| Need | Components | Key difference |
| --- | --- | --- |
| Text, secret, or OTP | [`TextInput`](https://blowerydev.github.io/mikata/ui/components/text-input.md), [`PasswordInput`](https://blowerydev.github.io/mikata/ui/components/password-input.md), [`PinInput`](https://blowerydev.github.io/mikata/ui/components/pin-input.md) | `PasswordInput` adds a visibility toggle; `PinInput` splits fixed-length cells with auto-advance. |
| Picking from options | [`Select`](https://blowerydev.github.io/mikata/ui/components/select.md), [`Autocomplete`](https://blowerydev.github.io/mikata/ui/components/autocomplete.md), [`MultiSelect`](https://blowerydev.github.io/mikata/ui/components/multi-select.md), [`TagsInput`](https://blowerydev.github.io/mikata/ui/components/tags-input.md) | `Select` picks one predefined option; `Autocomplete` allows free text with suggestions; `MultiSelect` picks multiple fixed options; `TagsInput` creates free-form tags. |
| Boolean or small choice | [`Switch`](https://blowerydev.github.io/mikata/ui/components/switch.md), [`Checkbox`](https://blowerydev.github.io/mikata/ui/components/checkbox.md), [`Radio`](https://blowerydev.github.io/mikata/ui/components/radio.md), [`Chip`](https://blowerydev.github.io/mikata/ui/components/chip.md) | Use `Switch` for settings that apply immediately, `Checkbox` for form submission, `Radio` for mutually exclusive choices, and `Chip` for compact filter bars. |
| Dates | [`DateInput`](https://blowerydev.github.io/mikata/ui/components/date-input.md), [`DatePickerInput`](https://blowerydev.github.io/mikata/ui/components/date-picker-input.md), [`DatePicker`](https://blowerydev.github.io/mikata/ui/components/date-picker.md) | `DateInput` lets users type a date directly; `DatePickerInput` opens a calendar popover (and supports ranges); `DatePicker` renders inline. |

### Model binding

Text and checkbox-style controls match Mikata's native `model()` helper shape. Selection controls expose native change events or typed `onChange` callbacks.

```tsx
import { signal, model } from 'mikata';
import { TextInput, Checkbox, Select } from '@mikata/ui';

const [name, setName] = signal('');
const [agree, setAgree] = signal(false);
const [role, setRole] = signal('reader');

<>
  <TextInput label="Name" {...model(name, setName)} />
  <Checkbox label="I agree" {...model(agree, setAgree, 'checkbox')} />
  <Select
    label="Role"
    data={[
      { value: 'reader', label: 'Reader' },
      { value: 'editor', label: 'Editor' },
    ]}
    value={role()}
    onChange={(event) => setRole(event.currentTarget.value)}
  />
</>
```

### Validation

Try a two-letter name, correct it and submit again. Toggle loading to see the form while validation is pending.

```tsx
<TextInput label="Project name" error={error} /> <Button type="submit">Validate</Button>
```

Inputs that use the shared wrapper accept `label`, `description`, `error`, `required`, and `aria-invalid`. Keep validation text close to the control it describes.

```tsx
<>
  <TextInput
    label="Email"
    type="email"
    required
    error={() => emailError()}
    aria-invalid={!!emailError()}
  />

  <NumberInput
    label="Seats"
    min={1}
    max={50}
    onValueChange={setSeats}
  />
</>
```

### Common props

| Prop | Use |
| --- | --- |
| `value` / `defaultValue` | Controlled or initial value for text, select, and range inputs. |
| `checked` / `defaultChecked` | Controlled or initial state for boolean inputs. |
| `size` | Applies a shared density scale (`xs`–`xl`). |
| `classNames` | Targets internal slots such as wrapper, input, label, or error. |

### Where next

- [Model binding](https://blowerydev.github.io/mikata/core/model-binding.md) explains `model()` for native and UI controls.
- [Forms](https://blowerydev.github.io/mikata/state/forms.md) covers schema validation with `@mikata/form`.
- [All components](https://blowerydev.github.io/mikata/ui/components.md) lets you visually browse every `@mikata/ui` component.

---

## Overlays

Overlay components layer contextual content above the document. Use them for dialogs, drawers, anchored panels, floating help, and page-level blocking states.

### Component gallery

For imperative workflows, pair `ConfirmModal` with `confirmDialog` and `Spotlight` with `createSpotlight`.

Modal

→

Focus-trapped dialog layered above the page with backdrop, Escape dismissal, and scroll lock.

ConfirmModal

→

Ready-made confirmation dialog (and imperative `confirmDialog()`) for destructive or risky actions.

Drawer

→

Slide-in side panel anchored to any viewport edge for filters, details, and mobile nav.

Spotlight

→

Command-palette search modal (Ctrl/Cmd+K) driven by `createSpotlight()`.

Popover

→

Floating panel anchored to a trigger element for compact forms, filters, or pickers.

Tooltip

→

Short floating label shown on hover or focus to clarify icon buttons and controls.

HoverCard

→

Rich preview card revealed on hover over a user handle, link, or entity.

Overlay

→

Semi-transparent or blurred backdrop layer for custom covers and disabled regions.

Affix

→

Portals floating controls (such as scroll-to-top buttons) to a fixed viewport corner.

Collapse

→

Smoothly animates vertical expand and collapse of any conditional region.

### Dialog state

Open the dialog, then choose Manage access. Tab stays inside the active panel. Press Escape once per layer to return to the original button.

```tsx
<Modal title="Project settings" centered onClose={close}>…</Modal>
```

Keep open state outside the overlay. `Modal` and `Drawer` require `onClose` so escape, close buttons, and outside clicks can all request the same state transition.

```tsx
import { Modal, Button, createDisclosure } from '@mikata/ui';

const modal = createDisclosure(false);

<>
  <Button onClick={modal.open}>Invite teammate</Button>
  {modal.opened() && (
    <Modal title="Invite teammate" onClose={modal.close} centered>
      <InviteForm />
    </Modal>
  )}
</>
```

### Anchored overlays

Tooltips wrap a trigger. Popovers receive a `target` node and dropdown children. Menus follow the same target-and-items pattern.

```tsx
import { Button, Popover, Tooltip } from '@mikata/ui';

<>
  <Tooltip label="Copy link" position="top">
    <Button variant="subtle">Copy</Button>
  </Tooltip>

  <Popover
    target={<Button variant="outline">Filters</Button>}
    position="bottom"
    withArrow
  >
    <FilterPanel />
  </Popover>
</>
```

### Behavior notes

| Concern | Guidance |
| --- | --- |
| Focus | Use dialogs for workflows that must hold focus until dismissed. |
| Dismissal | Wire `onClose` to the same state used by the trigger. |
| Scroll lock | Dialog components handle document-level locking internally. |
| RTL | Prefer drawer `'start'` and `'end'` positions for direction-aware layouts. |

### Where next

- [Navigation](https://blowerydev.github.io/mikata/ui/navigation.md) covers `Menu` and route-oriented controls.
- [Feedback](https://blowerydev.github.io/mikata/ui/feedback.md) covers loading overlays and notifications.

---

## Navigation

Navigation components move users between routes, pages, records, and local panels. They should reflect current state clearly and keep labels short enough to scan.

### Component gallery

Tabs

→

Tabbed interface for switching between sibling panels in the same view.

SegmentedControl

→

Sliding pill switcher for choosing one of 2–5 mutually exclusive views or modes.

Stepper

→

Multi-step progress header and content flow for wizards and onboarding.

NavLink

→

Sidebar navigation row with icons, descriptions, active styling, and nested children.

Breadcrumb

→

Hierarchical path trail showing the user’s location inside nested routes.

Pagination

→

Page-number navigation bar with sibling/boundary controls for tables and feeds.

Menu

→

Dropdown command list anchored to a trigger with keyboard navigation and dividers.

### Tabs

Tabs accept an item list with stable `value` keys. Use controlled `value` when route state owns the active tab.

```tsx
import { Tabs } from '@mikata/ui';

<Tabs
  defaultValue="activity"
  items={[
    { value: 'activity', label: 'Activity', content: <Activity /> },
    { value: 'settings', label: 'Settings', content: <Settings /> },
  ]}
/>
```

### Menus and pages

Focus Actions and press ↓ to open. Move between items with the arrow keys, press Enter to choose or Escape to return.

```tsx
<Menu target={() => <Button>Actions</Button>} items={items} />
```

Use a target factory so the menu can hydrate the visible button inside its wrapper. Pagination exposes controlled and default page modes for table and list views.

```tsx
import { Button, Menu, Pagination } from '@mikata/ui';

<>
  <Menu
    target={() => <Button variant="outline">Actions</Button>}
    items={[
      { type: 'label', label: 'Project' },
      { label: 'Rename', onClick: rename },
      { label: 'Archive', color: 'red', onClick: archive },
    ]}
  />

  <Pagination total={12} defaultValue={1} onChange={setPage} />
</>
```

### Common props

| Prop | Components | Use |
| --- | --- | --- |
| `value` / `defaultValue` | `Tabs`, `SegmentedControl`, `Pagination` | Controlled or initial active value. |
| `items` | `Tabs`, `Menu` | Declarative list of visible options. |
| `onChange` | Stateful navigation controls. | Reports active tab, segment, step, or page changes. |

### Where next

- [File routes](https://blowerydev.github.io/mikata/app/file-routes.md) covers app-level routing.
- [Layout](https://blowerydev.github.io/mikata/ui/layout.md) covers shells that hold navigation.

---

## Feedback

Feedback components communicate status without forcing navigation. Use them for validation summaries, async progress, transient confirmations, and loading placeholders.

### Component gallery

Alert

→

Inline status callout for errors, warnings, tips, and persistent notices.

Badge

→

Compact status pill for labels, tags, counts, and categories.

Indicator

→

Floating dot or count badge anchored to the corner of an avatar or button.

Loader

→

Animated spinner, dots, or bars indicator for indeterminate loading.

LoadingOverlay

→

Scoped backdrop and loader layered over a card, form, or section while busy.

Progress

→

Horizontal progress bar with optional label, stripes, and animation.

RingProgress

→

Circular SVG progress ring supporting multiple colored segments and a center label.

Skeleton

→

Animated placeholder shimmer matching text lines, circles, or card blocks while loading.

Notification

→

Dismissible status toast or inline banner with title, icon, and loading state.

### Status examples

```tsx
import { Alert, Badge, Progress } from '@mikata/ui';

<>
  <Alert title="Build failed" color="red" variant="light">
    Fix the TypeScript errors and try again.
  </Alert>

  <Badge color="green" variant="light">Healthy</Badge>
  <Progress value={72} label="72%" striped />
</>
```

### Loading and notification examples

```tsx
<Notification color="green" withBorder title="Saved">Project settings updated.</Notification>
```

```tsx
import { Notification, Loader, Skeleton } from '@mikata/ui';

<>
  <Notification title="Saved" color="green" withBorder>
    Project settings were updated.
  </Notification>

  <Loader size="sm" />
  <Skeleton height="16px" width="60%" />
</>
```

### Choosing feedback

| Situation | Component |
| --- | --- |
| Inline problem with a form or section | `Alert` |
| Small status next to text | `Badge` or `Indicator` |
| Known progress amount | `Progress` or `RingProgress` |
| Unknown loading duration | `Loader`, `Skeleton`, or `LoadingOverlay` |
| Transient success after an action | `Notification` or `toast` |

### Where next

- [Actions](https://blowerydev.github.io/mikata/ui/actions.md) covers button and action states that often trigger feedback.
- [Overlays](https://blowerydev.github.io/mikata/ui/overlays.md) covers loading overlays and dialogs.

---

## Data display

Data display components make records, media, and structured content easy to scan. Choose the component that matches the shape of the information, not only the visual style.

### Component gallery

Table

→

Structured data table with declarative columns, sorting, custom cell renderers, and striping.

VirtualList

→

Windowed list renderer that keeps scrolling smooth across thousands of rows.

Tree

→

Expandable hierarchical node tree with keyboard navigation and selection.

Card

→

Framed content surface with optional header, footer, and edge-to-edge CardSection blocks.

EmptyState

→

Centered placeholder with icon, heading, explanation, and call-to-action for empty views.

Accordion

→

Vertically stacked disclosure panels for FAQs, settings groups, and progressive detail.

Timeline

→

Chronological vertical feed with status bullets, connectors, and active progression.

Spoiler

→

Clamps tall content to a max height with a smooth "Show more / Hide" toggle.

Avatar

→

User profile image or monogram fallback, paired with overlapping AvatarGroup stacks.

Image

→

Responsive image element with radius, object-fit, and fallback handling.

BackgroundImage

→

Container that paints a cover background image behind foreground overlay content.

Highlight

→

Automatically highlights matching search substrings inside body text.

### Tables

```tsx
<Table striped withBorder columns={columns} data={teams} />
```

Tables take column definitions and row data. Use `render` for custom cells and `align` for numeric or action columns.

```tsx
import { Table } from '@mikata/ui';

<Table
  striped
  highlightOnHover
  columns={[
    { key: 'name', title: 'Name' },
    { key: 'status', title: 'Status' },
    { key: 'seats', title: 'Seats', align: 'right' },
  ]}
  data={[
    { name: 'Acme', status: 'Active', seats: 12 },
    { name: 'Globex', status: 'Trial', seats: 4 },
  ]}
/>
```

### Content blocks

Cards, accordions, avatars, and timelines are good building blocks for detail pages and activity feeds.

```tsx
import { Accordion, Avatar, Card, Timeline } from '@mikata/ui';

<>
  <Card withBorder header="Customer" footer="Updated today">
    <Avatar name="Ada Lovelace" color="blue" />
  </Card>

  <Accordion
    variant="contained"
    items={[
      { value: 'notes', label: 'Notes', content: 'Follow up next week.' },
    ]}
  />

  <Timeline
    items={[
      { title: 'Created', children: <p>Project opened</p> },
      { title: 'Reviewed', children: <p>Ready for approval</p> },
    ]}
  />
</>
```

### Choosing display components

| Need | Component |
| --- | --- |
| Compare many records by column | `Table` |
| Render thousands of same-height rows | `VirtualList` |
| Show one record with header/body/footer | `Card` |
| Represent nested items | `Tree` or `Accordion` |
| Show identity without an image | `Avatar` with `name` |

### Where next

- [Layout](https://blowerydev.github.io/mikata/ui/layout.md) covers containers and surfaces for data display.
- [Queries & mutations](https://blowerydev.github.io/mikata/state/queries.md) covers data fetching for records rendered in these components.

---

## Actions

Action components render semantic `button` controls for primary actions, icon-only toolbars, dismiss buttons, grouped controls, and clipboard copy triggers.

### Component gallery

Button

→

Primary interactive button supporting variants, sizes, colors, icons, and loading state.

ButtonGroup

→

Joins adjacent buttons into a connected segmented action bar.

ActionIcon

→

Compact square icon-only button for toolbars and inline controls.

CloseButton

→

Accessible dismiss icon button for modals, alerts, tags, and drawers.

Burger

→

Animated hamburger-to-close toggle button for mobile navigation drawers.

CopyButton

→

Headless clipboard helper that passes `copy` and timed `copied` state to children.

UnstyledButton

→

Reset semantic button primitive for building custom clickable surfaces.

### Button playground

Tweak variant, size, color, and state controls to preview `Button` and generate matching JSX.

```tsx
<Button>Save changes</Button>
```

### Variants and groups

```tsx
import { Button, ButtonGroup } from '@mikata/ui';

<>
  <Button variant="filled">Save</Button>
  <Button variant="outline">Preview</Button>
  <Button variant="subtle">Cancel</Button>

  <Button loading>Saving</Button>
  <Button disabled>Unavailable</Button>

  <ButtonGroup>
    <Button variant="outline">Back</Button>
    <Button>Next</Button>
  </ButtonGroup>
</>
```

### Icon and copy actions

Use `ActionIcon` for icon-only toolbar buttons (always pass an `aria-label`), `CloseButton` for dismiss controls, and `CopyButton` for clipboard actions with timed feedback.

```tsx
import { createIcon, Edit } from '@mikata/icons';
import { ActionIcon, Button, CloseButton, CopyButton } from '@mikata/ui';

<>
  <ActionIcon variant="subtle" aria-label="Edit">
    {createIcon(Edit, { size: 16 })}
  </ActionIcon>

  <CloseButton aria-label="Dismiss" onClick={dismiss} />

  <CopyButton value="pnpm add @mikata/ui">
    {({ copy, copied }) => (
      <Button variant="outline" size="sm" onClick={copy}>
        {copied ? 'Copied' : 'Copy install'}
      </Button>
    )}
  </CopyButton>
</>
```

### Common props

See the full interactive playground and generated TypeScript props for [Button](https://blowerydev.github.io/mikata/ui/components/button.md), [ActionIcon](https://blowerydev.github.io/mikata/ui/components/action-icon.md), [CloseButton](https://blowerydev.github.io/mikata/ui/components/close-button.md), and [CopyButton](https://blowerydev.github.io/mikata/ui/components/copy-button.md) on their dedicated pages, or browse [All components](https://blowerydev.github.io/mikata/ui/components.md).

| Prop | Components | Use |
| --- | --- | --- |
| `variant` | `Button`, `ActionIcon` | Sets visual emphasis (`filled`, `outline`, `light`, `subtle`, `transparent`). |
| `size` / `color` | `Button`, `ActionIcon`, `CloseButton` | Controls density scale and theme palette. |
| `loading` / `disabled` | `Button`, `ActionIcon` | Blocks interaction and communicates async or unavailable state. |
| `classNames` | Components with internal slots | Targets internal parts such as `root`, `label`, `loader`, or `icon`. |

### Where next

- [Feedback](https://blowerydev.github.io/mikata/ui/feedback.md) covers status alerts, loaders, and notifications triggered by actions.
- [All components](https://blowerydev.github.io/mikata/ui/components.md) provides a visual directory of every component and its interactive playground.

---

## Typography

Typography components style headings, body copy, links, inline code, keyboard shortcuts, lists, and small visual accents using theme tokens for consistent scale and contrast across light and dark schemes.

### Component gallery

Text

→

Themed body copy with size, weight, color, dimmed, and line-clamp options.

Title

→

Semantic heading (h1–h6) scaled by theme heading tokens.

Anchor

→

Styled inline hyperlink with hover underline and theme colors.

Kbd

→

Keyboard shortcut keycap for documenting hotkeys and commands.

Code

→

Inline or block monospace code snippet styled with theme tokens.

Mark

→

Highlighted inline text span for emphasis and callouts.

Blockquote

→

Indented quotation block with accent border, optional icon, and citation.

List

→

Ordered or unordered list with themed spacing and custom ListItem icons.

ThemeIcon

→

Framed square or circular icon badge styled with palette variants.

ColorSwatch

→

Circular or rounded color preview chip for palettes and pickers.

### Headings, copy, and inline semantics

Pair `Title` and `Text` for structured hierarchy, and reach for `Code`, `Kbd`, `Mark`, `Anchor`, and `Blockquote` when prose needs semantic emphasis.

```tsx
import { Anchor, Blockquote, Code, Kbd, Mark, Text, Title } from '@mikata/ui';

<>
  <Title order={3}>Release notes</Title>
  <Text size="sm" color="dimmed">
    Fine-grained reactivity without a virtual DOM.
  </Text>
  <p>
    Press <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd> to search, or highlight{' '}
    <Mark>breaking changes</Mark> inline with <Code>signal(0)</Code>.
  </p>
  <Anchor href="/start/introduction" underline="hover">
    Read the guide
  </Anchor>
  <Blockquote cite="— Mikata">
    Components run once to set up fine-grained reactive bindings.
  </Blockquote>
</>
```

### Lists and visual accents

Use `List` with `ListItem` for spaced bullet or numbered lists, `ThemeIcon` for framed palette icons, and `ColorSwatch` for color previews.

```tsx
import { createIcon, Check, Star } from '@mikata/icons';
import { ColorSwatch, Group, List, ListItem, ThemeIcon } from '@mikata/ui';

<>
  <List spacing="xs" size="sm">
    <ListItem>Semantic headings and body copy</ListItem>
    <ListItem>Inline code snippets and keyboard shortcuts</ListItem>
    <ListItem>Themed icon frames and color swatches</ListItem>
  </List>

  <Group gap="xs">
    <ThemeIcon variant="filled">{createIcon(Star, { size: 15 })}</ThemeIcon>
    <ThemeIcon variant="light" color="green">{createIcon(Check, { size: 15 })}</ThemeIcon>
    <ColorSwatch color="#1d6fd1" />
    <ColorSwatch color="#12b886" />
    <ColorSwatch color="#7950f2" />
  </Group>
</>
```

### Choosing typography

Open any component page—such as [Text](https://blowerydev.github.io/mikata/ui/components/text.md), [Title](https://blowerydev.github.io/mikata/ui/components/title.md), [Code](https://blowerydev.github.io/mikata/ui/components/code.md), or [List](https://blowerydev.github.io/mikata/ui/components/list.md)—for interactive playgrounds and generated TypeScript props.

| Need | Component |
| --- | --- |
| Semantic headings (`h1`–`h6`) | `Title` |
| Body copy, muted labels, and truncated lines | `Text` |
| Inline hyperlinks with theme colors | `Anchor` |
| Inline or block monospace code and hotkeys | `Code`, `Kbd` |
| Highlighted phrases and attributed quotes | `Mark`, `Blockquote` |
| Ordered or unordered item lists | `List` with `ListItem` |
| Framed icons and color chips | `ThemeIcon`, `ColorSwatch` |

### Where next

- [Theming](https://blowerydev.github.io/mikata/ui/theming.md) covers font families, heading scales, and color palettes.
- [All components](https://blowerydev.github.io/mikata/ui/components.md) provides a searchable directory of every component in `@mikata/ui`.

---

## UI utilities

`@mikata/ui` exports the helpers its components are built from. Names starting with `create` hold state and return signals or controls. Names starting with `on` attach behavior. Both clean up with the component that calls them.

```tsx
import { show, signal } from 'mikata';
import {
  Button, createDebouncedSignal, createDisclosure, Modal, onHotkeys, Stack, TextInput,
} from '@mikata/ui';

function Search() {
  const dialog = createDisclosure();
  const [query, setQuery] = signal('');
  const settledQuery = createDebouncedSignal(query, 250);

  onHotkeys({ 'mod+k': () => dialog.open() });

  return (
    <>
      <Button onClick={dialog.open}>Search</Button>
      {show(dialog.opened, () => (
        <Modal onClose={dialog.close} title="Search">
          <Stack>
            <TextInput label="Find" onInput={(event) => setQuery(event.currentTarget.value)} />
            <p>Results for {settledQuery()}</p>
          </Stack>
        </Modal>
      ))}
    </>
  );
}
```

### State

| Function | Returns |
| --- | --- |
| `createDisclosure(initial?)` | `opened`, `open`, `close` and `toggle` |
| `createToggle(options)` | `value`, `toggle` and `set`, cycling through the options |
| `createDebouncedSignal(source, delay)` | A signal that updates once the source stops changing |
| `createThrottledSignal(source, interval)` | A signal that updates at most once per interval |
| `createPrevious(source)` | The source's previous value |
| `createLocalStorage(key, initial)` | A signal pair saved to local storage. See [persistence](https://blowerydev.github.io/mikata/state/persistence.md) for versions and other storage |
| `createClipboard(timeout?)` | `copy(text)`, `copied`, `error` and `reset` |
| `createInterval(callback, delay, options?)` | `active`, `start`, `stop` and `toggle` |
| `createTimeout(callback, delay, options?)` | `start` and `clear` |

### Browser and device

| Function | Signal value |
| --- | --- |
| `createMediaQuery(query)` | Whether the query matches |
| `createReducedMotion()` | Whether the user prefers reduced motion |
| `createViewportSize()` | Window `width` and `height` |
| `createNetworkStatus()` | Whether the browser is online |
| `createPageVisibility()` | Whether the tab is visible |
| `createIdle(timeout, options?)` | Whether the user has been inactive that long |
| `createOs()` | The operating system, from the user agent |
| `createResizeObserver(ref)` | The element's `width` and `height` |
| `createIntersection(ref, options?)` | Returns `entry` and `isIntersecting` |

### Behavior

| Function | What it does |
| --- | --- |
| `onHotkeys(map, { allowInInputs })` | Handles shortcuts such as `mod+k`, where `mod` is Command on a Mac and Control elsewhere. Ignored while typing unless `allowInInputs` is set |
| `onClickOutside(ref, handler)` | Runs when a click lands outside the element |
| `onFocusTrap(ref, { initialFocus })` | Keeps keyboard focus inside the element, and restores it afterwards |
| `onScrollLock()` | Stops the page from scrolling |
| `onDocumentTitle(getTitle)` | Keeps the tab title in step with a signal. In Kit, use [useMeta](https://blowerydev.github.io/mikata/app/metadata.md) |
| `onPageLeave(shouldBlock)` | Asks before the tab is closed or reloaded. For moves inside the app use a [router guard](https://blowerydev.github.io/mikata/routing/router.md) |
| `onWindowEvent()`, `onDocumentEvent()` | Typed event listeners |

### Server rendering

> **Call browser-only utilities inside onMount():** `createMediaQuery`, `createReducedMotion`, `createViewportSize`, `createNetworkStatus`, `onPageLeave`, `onScrollLock` and `onWindowEvent` read `window` or the page body as soon as they are called, which fails on the server. In a server-rendered app, call them in `onMount()`.

```tsx
import { effect, onMount, signal } from 'mikata';
import { createMediaQuery } from '@mikata/ui';

function Navigation() {
  const [wide, setWide] = signal(false); // what the server renders

  onMount(() => {
    const matches = createMediaQuery('(min-width: 60rem)');
    effect(() => setWide(matches()));
  });

  return <nav data-layout={wide() ? 'row' : 'menu'} />;
}
```

### Large lists

`VirtualList` renders only the visible rows. `createVirtualizer()` is the logic behind it, for a layout of your own. The list reads `data` once, when it is created.

```tsx
import { VirtualList } from '@mikata/ui';

const rows = Array.from({ length: 10_000 }, (_, i) => ({ name: `Row ${i + 1}` }));

<VirtualList
  data={rows}
  itemSize={36}
  size={400}
  renderItem={(row) => <div>{row.name}</div>}
/>
```

### Built-in text

Components use short English labels for buttons and empty states. Replace any of them for the part of the app below the call.

```tsx
import { provideUILabels } from '@mikata/ui';

function App() {
  provideUILabels({
    close: 'Fermer',
    loading: 'Chargement...',
    noResults: 'Aucun résultat',
  });
  return <main>{/* app */}</main>;
}
```

The other keys are `previous`, `next`, `required`, `optional`, `showPassword`, `hidePassword`, `clear` and `remove`. Your own components can read them with `useUILabels()`.

### For component authors

- `mergeClasses(...classes)` joins class names and skips empty ones.
- `mergeRefs(...refs)` fills several refs from one element.
- `uniqueId(prefix?)` makes ids for labels and descriptions.
- `copyText(text)` copies without tracking state.
- `useTheme()`, `useDirection()` and `useComponentDefaults()` read the nearest [theme](https://blowerydev.github.io/mikata/ui/theming.md). `flattenTheme()` turns a theme into CSS variables.

The names `useDisclosure`, `useClickOutside`, `useFocusTrap`, `useScrollLock`, `useMediaQuery`, `useLocalStorage` and `useId` are deprecated aliases.

### Where next

- [Component props](https://blowerydev.github.io/mikata/ui/components.md) lists every component.
- [Props & lifecycle helpers](https://blowerydev.github.io/mikata/core/props-lifecycle.md) covers timers, listeners and observers without the UI package.
