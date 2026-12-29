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

The UI docs are grouped by workflow rather than alphabetically. Category pages such as [Actions](https://blowerydev.github.io/mikata/ui/actions.md) and [Inputs](https://blowerydev.github.io/mikata/ui/inputs.md) list the relevant components, shared props, live playgrounds, and examples, with every component chip linking to its generated props entry in [Component props](https://blowerydev.github.io/mikata/ui/components.md).

#### [Layout](https://blowerydev.github.io/mikata/ui/layout.md)

Structure pages and align content.

[`Box`](https://blowerydev.github.io/mikata/ui/components.md#Box), [`Stack`](https://blowerydev.github.io/mikata/ui/components.md#Stack), [`Group`](https://blowerydev.github.io/mikata/ui/components.md#Group), [`Grid`](https://blowerydev.github.io/mikata/ui/components.md#Grid), [`Flex`](https://blowerydev.github.io/mikata/ui/components.md#Flex), [`AppShell`](https://blowerydev.github.io/mikata/ui/components.md#AppShell)

#### [Inputs](https://blowerydev.github.io/mikata/ui/inputs.md)

Collect and validate user input.

[`TextInput`](https://blowerydev.github.io/mikata/ui/components.md#TextInput), [`Select`](https://blowerydev.github.io/mikata/ui/components.md#Select), [`Checkbox`](https://blowerydev.github.io/mikata/ui/components.md#Checkbox), [`Slider`](https://blowerydev.github.io/mikata/ui/components.md#Slider), [`DateInput`](https://blowerydev.github.io/mikata/ui/components.md#DateInput)

#### [Feedback](https://blowerydev.github.io/mikata/ui/feedback.md)

Show status, progress, and short-lived messages.

[`Alert`](https://blowerydev.github.io/mikata/ui/components.md#Alert), [`Badge`](https://blowerydev.github.io/mikata/ui/components.md#Badge), [`Loader`](https://blowerydev.github.io/mikata/ui/components.md#Loader), [`Progress`](https://blowerydev.github.io/mikata/ui/components.md#Progress), [`Notification`](https://blowerydev.github.io/mikata/ui/components.md#Notification)

#### [Data display](https://blowerydev.github.io/mikata/ui/data-display.md)

Present records, media, and dense content.

[`Table`](https://blowerydev.github.io/mikata/ui/components.md#Table), [`Card`](https://blowerydev.github.io/mikata/ui/components.md#Card), [`Avatar`](https://blowerydev.github.io/mikata/ui/components.md#Avatar), [`Accordion`](https://blowerydev.github.io/mikata/ui/components.md#Accordion), [`VirtualList`](https://blowerydev.github.io/mikata/ui/components.md#VirtualList)

#### [Navigation](https://blowerydev.github.io/mikata/ui/navigation.md)

Move between views and local panels.

[`Tabs`](https://blowerydev.github.io/mikata/ui/components.md#Tabs), [`Menu`](https://blowerydev.github.io/mikata/ui/components.md#Menu), [`Pagination`](https://blowerydev.github.io/mikata/ui/components.md#Pagination), [`Breadcrumb`](https://blowerydev.github.io/mikata/ui/components.md#Breadcrumb), [`Stepper`](https://blowerydev.github.io/mikata/ui/components.md#Stepper)

#### [Overlays](https://blowerydev.github.io/mikata/ui/overlays.md)

Layer contextual content above the page.

[`Modal`](https://blowerydev.github.io/mikata/ui/components.md#Modal), [`Drawer`](https://blowerydev.github.io/mikata/ui/components.md#Drawer), [`Popover`](https://blowerydev.github.io/mikata/ui/components.md#Popover), [`Tooltip`](https://blowerydev.github.io/mikata/ui/components.md#Tooltip), [`HoverCard`](https://blowerydev.github.io/mikata/ui/components.md#HoverCard)

#### [Actions](https://blowerydev.github.io/mikata/ui/actions.md)

Trigger actions at different emphasis levels.

[`Button`](https://blowerydev.github.io/mikata/ui/components.md#Button), [`ActionIcon`](https://blowerydev.github.io/mikata/ui/components.md#ActionIcon), [`CloseButton`](https://blowerydev.github.io/mikata/ui/components.md#CloseButton), [`ButtonGroup`](https://blowerydev.github.io/mikata/ui/components.md#ButtonGroup)

#### [Typography & misc](https://blowerydev.github.io/mikata/ui/components.md#Text)

Display headings, prose, code, shortcuts, and swatches.

[`Text`](https://blowerydev.github.io/mikata/ui/components.md#Text), [`Title`](https://blowerydev.github.io/mikata/ui/components.md#Title), [`Anchor`](https://blowerydev.github.io/mikata/ui/components.md#Anchor), [`Code`](https://blowerydev.github.io/mikata/ui/components.md#Code), [`Kbd`](https://blowerydev.github.io/mikata/ui/components.md#Kbd), [`ThemeIcon`](https://blowerydev.github.io/mikata/ui/components.md#ThemeIcon), [`ColorSwatch`](https://blowerydev.github.io/mikata/ui/components.md#ColorSwatch)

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

### Sub-groups

#### Spacing and alignment

Small primitives for rows, stacks, gaps, and centering.

[`Stack`](https://blowerydev.github.io/mikata/ui/components.md#Stack), [`Group`](https://blowerydev.github.io/mikata/ui/components.md#Group), [`Flex`](https://blowerydev.github.io/mikata/ui/components.md#Flex), [`Center`](https://blowerydev.github.io/mikata/ui/components.md#Center), [`Space`](https://blowerydev.github.io/mikata/ui/components.md#Space)

#### Page structure

Constrain content and build dashboard shells.

[`Container`](https://blowerydev.github.io/mikata/ui/components.md#Container), [`AppShell`](https://blowerydev.github.io/mikata/ui/components.md#AppShell), [`Grid`](https://blowerydev.github.io/mikata/ui/components.md#Grid), [`GridCol`](https://blowerydev.github.io/mikata/ui/components.md#GridCol), [`SimpleGrid`](https://blowerydev.github.io/mikata/ui/components.md#SimpleGrid)

#### Surfaces

Frame content without inventing one-off wrappers.

[`Paper`](https://blowerydev.github.io/mikata/ui/components.md#Paper), [`Divider`](https://blowerydev.github.io/mikata/ui/components.md#Divider), [`ScrollArea`](https://blowerydev.github.io/mikata/ui/components.md#ScrollArea), [`AspectRatio`](https://blowerydev.github.io/mikata/ui/components.md#AspectRatio)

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

Input components follow native form semantics while adding labels, descriptions, errors, sizing, and themed styling. Most controls support controlled and default value modes.

### Sub-groups

#### Text and numbers

Single-line, multi-line, password, numeric, and PIN entry.

[`TextInput`](https://blowerydev.github.io/mikata/ui/components.md#TextInput), [`Textarea`](https://blowerydev.github.io/mikata/ui/components.md#Textarea), [`PasswordInput`](https://blowerydev.github.io/mikata/ui/components.md#PasswordInput), [`NumberInput`](https://blowerydev.github.io/mikata/ui/components.md#NumberInput), [`PinInput`](https://blowerydev.github.io/mikata/ui/components.md#PinInput)

#### Choices

Boolean, single-select, multi-select, tag, chip, and rating input.

[`Checkbox`](https://blowerydev.github.io/mikata/ui/components.md#Checkbox), [`CheckboxGroup`](https://blowerydev.github.io/mikata/ui/components.md#CheckboxGroup), [`Radio`](https://blowerydev.github.io/mikata/ui/components.md#Radio), [`RadioGroup`](https://blowerydev.github.io/mikata/ui/components.md#RadioGroup), [`Switch`](https://blowerydev.github.io/mikata/ui/components.md#Switch), [`Select`](https://blowerydev.github.io/mikata/ui/components.md#Select), [`MultiSelect`](https://blowerydev.github.io/mikata/ui/components.md#MultiSelect), [`TagsInput`](https://blowerydev.github.io/mikata/ui/components.md#TagsInput), [`Rating`](https://blowerydev.github.io/mikata/ui/components.md#Rating), [`Chip`](https://blowerydev.github.io/mikata/ui/components.md#Chip)

#### Ranges and files

Numeric ranges and file selection helpers.

[`Slider`](https://blowerydev.github.io/mikata/ui/components.md#Slider), [`RangeSlider`](https://blowerydev.github.io/mikata/ui/components.md#RangeSlider), [`FileInput`](https://blowerydev.github.io/mikata/ui/components.md#FileInput), [`FileButton`](https://blowerydev.github.io/mikata/ui/components.md#FileButton), [`Dropzone`](https://blowerydev.github.io/mikata/ui/components.md#Dropzone)

#### Dates

Calendar widgets, date picker inputs, and time input.

[`Calendar`](https://blowerydev.github.io/mikata/ui/components.md#Calendar), [`DatePicker`](https://blowerydev.github.io/mikata/ui/components.md#DatePicker), [`DateInput`](https://blowerydev.github.io/mikata/ui/components.md#DateInput), [`DatePickerInput`](https://blowerydev.github.io/mikata/ui/components.md#DatePickerInput), [`TimeInput`](https://blowerydev.github.io/mikata/ui/components.md#TimeInput)

### Model binding

```tsx
<Select label="Team role" data={roles} value={role()} onChange={...} />
```

### Date input

Enter a date such as `2027-04-17` and press Enter, or choose a day from the calendar.

```tsx
<DateInput label="Start date" locale="en-US" onChange={setDate} />
```

Text and checkbox-style controls match Mikata's native `model()` helper shape. Selection controls expose native change events so you can write the selected value directly.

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
| `size` | Applies a shared density scale. |
| `classNames` | Targets internal slots such as wrapper, input, label, or error. |

### Where next

- [Model binding](https://blowerydev.github.io/mikata/core/model-binding.md) explains `model()` for native and UI controls.
- [i18n](https://blowerydev.github.io/mikata/state/i18n.md) covers translating labels and validation copy.

---

## Overlays

Overlay components layer contextual content above the document. Use them for dialogs, drawers, anchored panels, floating help, and page-level blocking states.

### Sub-groups

#### Dialogs

Large interactions that need focus and dismissal behavior.

[`Modal`](https://blowerydev.github.io/mikata/ui/components.md#Modal), [`ConfirmModal`](https://blowerydev.github.io/mikata/ui/components.md#ConfirmModal), [`confirmDialog`](https://blowerydev.github.io/mikata/ui/components.md#ConfirmModal), [`Spotlight`](https://blowerydev.github.io/mikata/ui/components.md#Spotlight), [`createSpotlight`](https://blowerydev.github.io/mikata/ui/components.md#Spotlight), [`Drawer`](https://blowerydev.github.io/mikata/ui/components.md#Drawer)

#### Anchored content

Small contextual layers tied to a trigger element.

[`Popover`](https://blowerydev.github.io/mikata/ui/components.md#Popover), [`Tooltip`](https://blowerydev.github.io/mikata/ui/components.md#Tooltip), [`HoverCard`](https://blowerydev.github.io/mikata/ui/components.md#HoverCard), [`Menu`](https://blowerydev.github.io/mikata/ui/components.md#Menu)

#### Page layers

Visual overlays and fixed-position content.

[`Overlay`](https://blowerydev.github.io/mikata/ui/components.md#Overlay), [`LoadingOverlay`](https://blowerydev.github.io/mikata/ui/components.md#LoadingOverlay), [`Affix`](https://blowerydev.github.io/mikata/ui/components.md#Affix)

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

### Sub-groups

#### Local views

Switch content inside the current page.

[`Tabs`](https://blowerydev.github.io/mikata/ui/components.md#Tabs), [`SegmentedControl`](https://blowerydev.github.io/mikata/ui/components.md#SegmentedControl), [`Stepper`](https://blowerydev.github.io/mikata/ui/components.md#Stepper)

#### Route and record navigation

Represent location, hierarchy, and page ranges.

[`NavLink`](https://blowerydev.github.io/mikata/ui/components.md#NavLink), [`Breadcrumb`](https://blowerydev.github.io/mikata/ui/components.md#Breadcrumb), [`Pagination`](https://blowerydev.github.io/mikata/ui/components.md#Pagination)

#### Commands

Open compact action lists from a trigger.

[`Menu`](https://blowerydev.github.io/mikata/ui/components.md#Menu)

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

### Sub-groups

#### Status

Persistent messages and compact status markers.

[`Alert`](https://blowerydev.github.io/mikata/ui/components.md#Alert), [`Badge`](https://blowerydev.github.io/mikata/ui/components.md#Badge), [`Indicator`](https://blowerydev.github.io/mikata/ui/components.md#Indicator)

#### Loading

Busy states, progress, and placeholders.

[`Loader`](https://blowerydev.github.io/mikata/ui/components.md#Loader), [`LoadingOverlay`](https://blowerydev.github.io/mikata/ui/components.md#LoadingOverlay), [`Progress`](https://blowerydev.github.io/mikata/ui/components.md#Progress), [`RingProgress`](https://blowerydev.github.io/mikata/ui/components.md#RingProgress), [`Skeleton`](https://blowerydev.github.io/mikata/ui/components.md#Skeleton)

#### Notifications

Short-lived or dismissible feedback near the edge of a workflow.

[`Notification`](https://blowerydev.github.io/mikata/ui/components.md#Notification), [`toast`](https://blowerydev.github.io/mikata/packages/ui.md#core-apis)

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

### Sub-groups

#### Records

Dense row-based data and very long lists.

[`Table`](https://blowerydev.github.io/mikata/ui/components.md#Table), [`VirtualList`](https://blowerydev.github.io/mikata/ui/components.md#VirtualList), [`Tree`](https://blowerydev.github.io/mikata/ui/components.md#Tree)

#### Content blocks

Framed content, expandable sections, and timelines.

[`Card`](https://blowerydev.github.io/mikata/ui/components.md#Card), [`CardSection`](https://blowerydev.github.io/mikata/ui/components.md#CardSection), [`EmptyState`](https://blowerydev.github.io/mikata/ui/components.md#EmptyState), [`Accordion`](https://blowerydev.github.io/mikata/ui/components.md#Accordion), [`Timeline`](https://blowerydev.github.io/mikata/ui/components.md#Timeline), [`Spoiler`](https://blowerydev.github.io/mikata/ui/components.md#Spoiler)

#### Media and text helpers

Images, avatars, highlighted text, code, and keyboard labels.

[`Avatar`](https://blowerydev.github.io/mikata/ui/components.md#Avatar), [`Image`](https://blowerydev.github.io/mikata/ui/components.md#Image), [`BackgroundImage`](https://blowerydev.github.io/mikata/ui/components.md#BackgroundImage), [`Highlight`](https://blowerydev.github.io/mikata/ui/components.md#Highlight), [`Kbd`](https://blowerydev.github.io/mikata/ui/components.md#Kbd), [`Code`](https://blowerydev.github.io/mikata/ui/components.md#Code)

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

### Sub-groups

#### Buttons

Labeled actions, grouped buttons, and unstyled interactive primitives.

[`Button`](https://blowerydev.github.io/mikata/ui/components.md#Button), [`ButtonGroup`](https://blowerydev.github.io/mikata/ui/components.md#ButtonGroup), [`UnstyledButton`](https://blowerydev.github.io/mikata/ui/components.md#UnstyledButton)

#### Icon & utility actions

Compact icon triggers, dismiss buttons, menu toggles, and copy helpers.

[`ActionIcon`](https://blowerydev.github.io/mikata/ui/components.md#ActionIcon), [`CloseButton`](https://blowerydev.github.io/mikata/ui/components.md#CloseButton), [`Burger`](https://blowerydev.github.io/mikata/ui/components.md#Burger), [`CopyButton`](https://blowerydev.github.io/mikata/ui/components.md#CopyButton)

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

See the full generated TypeScript props for [Button](https://blowerydev.github.io/mikata/ui/components.md#Button), [ActionIcon](https://blowerydev.github.io/mikata/ui/components.md#ActionIcon), [CloseButton](https://blowerydev.github.io/mikata/ui/components.md#CloseButton), and [CopyButton](https://blowerydev.github.io/mikata/ui/components.md#CopyButton) in [Component props](https://blowerydev.github.io/mikata/ui/components.md).

| Prop | Components | Use |
| --- | --- | --- |
| `variant` | `Button`, `ActionIcon` | Sets visual emphasis (`filled`, `outline`, `light`, `subtle`, `transparent`). |
| `size` / `color` | `Button`, `ActionIcon`, `CloseButton` | Controls density scale and theme palette. |
| `loading` / `disabled` | `Button`, `ActionIcon` | Blocks interaction and communicates async or unavailable state. |
| `classNames` | Components with internal slots | Targets internal parts such as `root`, `label`, `loader`, or `icon`. |

### Where next

- [Feedback](https://blowerydev.github.io/mikata/ui/feedback.md) covers status alerts, loaders, and notifications triggered by actions.
- [Component props](https://blowerydev.github.io/mikata/ui/components.md#Button) lists every generated prop for all button and action components.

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
