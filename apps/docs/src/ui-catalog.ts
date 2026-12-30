/**
 * Canonical catalog metadata for `@mikata/ui` component pages.
 *
 * Shared across routes, sidebar nested navigation, search indexing,
 * chips, and tests. Component prop tables and `classNames` slots are
 * extracted from TypeScript types via `virtual:ui-components`.
 */

export interface CategoryMeta {
  /** Category display label used in gallery pills, breadcrumbs, and sidebar. */
  label: string;
  /** Route path of the category guide page. */
  href: string;
  /** Raw `ui-props.ts` group titles that belong to this category. */
  sourceGroups: readonly string[];
}

export const UI_CATEGORIES: readonly CategoryMeta[] = [
  { label: 'Layout', href: '/ui/layout', sourceGroups: ['Layout'] },
  { label: 'Inputs', href: '/ui/inputs', sourceGroups: ['Form Inputs', 'Dates'] },
  { label: 'Actions', href: '/ui/actions', sourceGroups: ['Buttons'] },
  { label: 'Feedback', href: '/ui/feedback', sourceGroups: ['Feedback'] },
  { label: 'Data display', href: '/ui/data-display', sourceGroups: ['Data Display', 'Virtualization'] },
  { label: 'Navigation', href: '/ui/navigation', sourceGroups: ['Navigation'] },
  { label: 'Overlays', href: '/ui/overlays', sourceGroups: ['Overlays', 'Behavior'] },
  { label: 'Typography', href: '/ui/components?category=Typography', sourceGroups: ['Typography'] },
];

/**
 * Companion sub-components documented on their parent component's page
 * instead of getting a thin standalone page of their own.
 */
export const PAIRED_COMPONENTS: Record<string, string> = {
  GridCol: 'Grid',
  ListItem: 'List',
  CheckboxGroup: 'Checkbox',
  RadioGroup: 'Radio',
  ChipGroup: 'Chip',
  MonthPickerInput: 'DatePickerInput',
  YearPickerInput: 'DatePickerInput',
  CardSection: 'Card',
  AvatarGroup: 'Avatar',
};

export function componentSlug(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

export function componentPath(name: string): string {
  const parent = PAIRED_COMPONENTS[name];
  if (parent) {
    return `/ui/components/${componentSlug(parent)}#${name}`;
  }
  return `/ui/components/${componentSlug(name)}`;
}

export function categoryForSourceGroup(sourceGroup: string): CategoryMeta {
  return (
    UI_CATEGORIES.find((cat) => cat.sourceGroups.includes(sourceGroup)) ??
    UI_CATEGORIES[0]!
  );
}

export function companionNamesFor(parentName: string): string[] {
  return Object.entries(PAIRED_COMPONENTS)
    .filter(([, parent]) => parent === parentName)
    .map(([child]) => child);
}

export interface ComponentMeta {
  summary: string;
  related?: readonly string[];
}

export const COMPONENT_META: Record<string, ComponentMeta> = {
  // Layout
  Box: {
    summary: 'Polymorphic layout primitive for spacing, display, and themed container styling.',
    related: ['Paper', 'Stack', 'Group', 'Flex'],
  },
  Stack: {
    summary: 'Arranges children vertically with token-based spacing and alignment.',
    related: ['Group', 'Flex', 'SimpleGrid', 'Space'],
  },
  Group: {
    summary: 'Arranges children horizontally in a wrapping flex row with consistent gaps.',
    related: ['Stack', 'Flex', 'ButtonGroup', 'Center'],
  },
  Grid: {
    summary: 'Responsive 12-column CSS grid container paired with GridCol column spans.',
    related: ['SimpleGrid', 'Flex', 'Stack', 'Container'],
  },
  Flex: {
    summary: 'Low-level flexbox container exposing direction, wrap, align, justify, and gap.',
    related: ['Group', 'Stack', 'Center', 'Grid'],
  },
  SimpleGrid: {
    summary: 'Equal-width multi-column CSS grid for cards, galleries, and dashboards.',
    related: ['Grid', 'Group', 'Stack', 'Container'],
  },
  Container: {
    summary: 'Centers page content horizontally and constrains maximum reading width.',
    related: ['AppShell', 'Paper', 'Center', 'Stack'],
  },
  Center: {
    summary: 'Centers a child horizontally and vertically inside its container.',
    related: ['Flex', 'Group', 'Stack', 'Container'],
  },
  AspectRatio: {
    summary: 'Locks media, embeds, or cards to a consistent width-to-height ratio.',
    related: ['Image', 'BackgroundImage', 'Card', 'Box'],
  },
  Paper: {
    summary: 'Themed surface container with optional border, shadow, radius, and padding.',
    related: ['Card', 'Box', 'Fieldset', 'Divider'],
  },
  Divider: {
    summary: 'Horizontal or vertical separator rule with optional inline label.',
    related: ['Space', 'Paper', 'Card', 'Stack'],
  },
  Space: {
    summary: 'Explicit horizontal or vertical spacer using theme spacing tokens.',
    related: ['Divider', 'Stack', 'Group', 'Box'],
  },
  VisuallyHidden: {
    summary: 'Hides content visually while keeping it accessible to screen readers.',
    related: ['Box', 'ActionIcon', 'CloseButton'],
  },
  AppShell: {
    summary: 'Responsive application frame with header, navbar, aside, footer, and main slots.',
    related: ['Container', 'ScrollArea', 'Drawer', 'NavLink'],
  },
  ScrollArea: {
    summary: 'Constrained scrollable region with clean themed scrollbars.',
    related: ['AppShell', 'VirtualList', 'Paper', 'Modal'],
  },

  // Typography
  Text: {
    summary: 'Themed body copy with size, weight, color, dimmed, and line-clamp options.',
    related: ['Title', 'Anchor', 'Highlight', 'Mark'],
  },
  Title: {
    summary: 'Semantic heading (h1–h6) scaled by theme heading tokens.',
    related: ['Text', 'Divider', 'Blockquote', 'Card'],
  },
  Anchor: {
    summary: 'Styled inline hyperlink with hover underline and theme colors.',
    related: ['Text', 'NavLink', 'Breadcrumb', 'Button'],
  },
  Kbd: {
    summary: 'Keyboard shortcut keycap for documenting hotkeys and commands.',
    related: ['Code', 'Badge', 'Tooltip', 'Spotlight'],
  },
  Code: {
    summary: 'Inline or block monospace code snippet styled with theme tokens.',
    related: ['Kbd', 'Text', 'Mark', 'Blockquote'],
  },
  Mark: {
    summary: 'Highlighted inline text span for emphasis and callouts.',
    related: ['Highlight', 'Text', 'Badge', 'Code'],
  },
  Blockquote: {
    summary: 'Indented quotation block with accent border, optional icon, and citation.',
    related: ['Alert', 'Paper', 'Text', 'Title'],
  },
  List: {
    summary: 'Ordered or unordered list with themed spacing and custom ListItem icons.',
    related: ['Timeline', 'Tree', 'Accordion', 'Text'],
  },
  ThemeIcon: {
    summary: 'Framed square or circular icon badge styled with palette variants.',
    related: ['ActionIcon', 'Avatar', 'Badge', 'ColorSwatch'],
  },
  ColorSwatch: {
    summary: 'Circular or rounded color preview chip for palettes and pickers.',
    related: ['Badge', 'ThemeIcon', 'Indicator', 'Avatar'],
  },

  // Actions / Buttons
  Button: {
    summary: 'Primary interactive button supporting variants, sizes, colors, icons, and loading state.',
    related: ['ActionIcon', 'ButtonGroup', 'UnstyledButton', 'CopyButton'],
  },
  ActionIcon: {
    summary: 'Compact square icon-only button for toolbars and inline controls.',
    related: ['Button', 'CloseButton', 'Burger', 'ThemeIcon'],
  },
  CloseButton: {
    summary: 'Accessible dismiss icon button for modals, alerts, tags, and drawers.',
    related: ['ActionIcon', 'Button', 'Alert', 'Modal'],
  },
  ButtonGroup: {
    summary: 'Joins adjacent buttons into a connected segmented action bar.',
    related: ['Button', 'SegmentedControl', 'Group', 'ActionIcon'],
  },
  UnstyledButton: {
    summary: 'Reset semantic button primitive for building custom clickable surfaces.',
    related: ['Button', 'ActionIcon', 'NavLink', 'Box'],
  },
  Burger: {
    summary: 'Animated hamburger-to-close toggle button for mobile navigation drawers.',
    related: ['ActionIcon', 'Drawer', 'AppShell', 'Menu'],
  },
  CopyButton: {
    summary: 'Headless clipboard helper that passes `copy` and timed `copied` state to children.',
    related: ['Button', 'ActionIcon', 'Tooltip', 'Code'],
  },

  // Feedback
  Loader: {
    summary: 'Animated spinner, dots, or bars indicator for indeterminate loading.',
    related: ['LoadingOverlay', 'Progress', 'Skeleton', 'Button'],
  },
  LoadingOverlay: {
    summary: 'Scoped backdrop and loader layered over a card, form, or section while busy.',
    related: ['Loader', 'Overlay', 'Skeleton', 'Progress'],
  },
  Alert: {
    summary: 'Inline status callout for errors, warnings, tips, and persistent notices.',
    related: ['Notification', 'Blockquote', 'Badge', 'Modal'],
  },
  Badge: {
    summary: 'Compact status pill for labels, tags, counts, and categories.',
    related: ['Indicator', 'Chip', 'ColorSwatch', 'Alert'],
  },
  Indicator: {
    summary: 'Floating dot or count badge anchored to the corner of an avatar or button.',
    related: ['Badge', 'Avatar', 'ActionIcon', 'Notification'],
  },
  Progress: {
    summary: 'Horizontal progress bar with optional label, stripes, and animation.',
    related: ['RingProgress', 'Loader', 'Slider', 'Skeleton'],
  },
  RingProgress: {
    summary: 'Circular SVG progress ring supporting multiple colored segments and a center label.',
    related: ['Progress', 'Loader', 'Badge', 'Card'],
  },
  Skeleton: {
    summary: 'Animated placeholder shimmer matching text lines, circles, or card blocks while loading.',
    related: ['Loader', 'LoadingOverlay', 'Card', 'EmptyState'],
  },
  Notification: {
    summary: 'Dismissible status toast or inline banner with title, icon, and loading state.',
    related: ['Alert', 'Loader', 'Badge', 'Modal'],
  },

  // Form Inputs
  Input: {
    summary: 'Low-level styled input primitive without label/error wrapper for custom field layouts.',
    related: ['TextInput', 'Fieldset', 'NumberInput', 'PasswordInput'],
  },
  TextInput: {
    summary: 'Single-line text field with label, description, validation error, and left/right sections.',
    related: ['Textarea', 'PasswordInput', 'NumberInput', 'Input'],
  },
  Textarea: {
    summary: 'Multi-line text input with configurable rows, optional auto-resize, and validation wrapper.',
    related: ['TextInput', 'Input', 'Fieldset'],
  },
  PasswordInput: {
    summary: 'Masked password field with an accessible built-in show/hide visibility toggle.',
    related: ['TextInput', 'PinInput', 'Input'],
  },
  NumberInput: {
    summary: 'Numeric text field with min/max clamping, step precision, and increment/decrement controls.',
    related: ['Slider', 'RangeSlider', 'TextInput', 'PinInput'],
  },
  PinInput: {
    summary: 'Segmented single-character boxes with auto-advance and paste support for OTPs and PINs.',
    related: ['PasswordInput', 'NumberInput', 'TextInput'],
  },
  Checkbox: {
    summary: 'Boolean checkbox control supporting indeterminate state and multi-choice CheckboxGroup.',
    related: ['Switch', 'Radio', 'Chip', 'MultiSelect'],
  },
  Radio: {
    summary: 'Single-choice radio button paired with RadioGroup for mutually exclusive options.',
    related: ['Checkbox', 'SegmentedControl', 'Select', 'Chip'],
  },
  Switch: {
    summary: 'Instant on/off toggle switch best suited for settings that take effect immediately.',
    related: ['Checkbox', 'Radio', 'Chip'],
  },
  Select: {
    summary: 'Pick a single option from a dropdown list with optional search and clear support.',
    related: ['Autocomplete', 'MultiSelect', 'Radio', 'SegmentedControl'],
  },
  Autocomplete: {
    summary: 'Free-text input with live filtered suggestions so users can pick or type a custom value.',
    related: ['Select', 'TagsInput', 'MultiSelect', 'TextInput'],
  },
  MultiSelect: {
    summary: 'Select multiple predefined options rendered as removable pills with search filtering.',
    related: ['TagsInput', 'Select', 'Checkbox', 'Chip'],
  },
  TagsInput: {
    summary: 'Enter and manage multiple free-form strings or suggestions as removable tag pills.',
    related: ['MultiSelect', 'Autocomplete', 'Chip', 'TextInput'],
  },
  Slider: {
    summary: 'Single-thumb range slider for continuous or stepped numeric selection.',
    related: ['RangeSlider', 'NumberInput', 'Rating', 'Progress'],
  },
  RangeSlider: {
    summary: 'Dual-thumb slider for choosing a minimum and maximum numeric interval.',
    related: ['Slider', 'NumberInput', 'DatePickerInput'],
  },
  Rating: {
    summary: 'Interactive star rating selector with configurable count, fractions, and read-only mode.',
    related: ['Slider', 'Radio', 'Badge'],
  },
  Chip: {
    summary: 'Selectable pill toggle for compact filter bars, paired with ChipGroup.',
    related: ['Badge', 'Checkbox', 'SegmentedControl', 'MultiSelect'],
  },
  Fieldset: {
    summary: 'Semantic HTML fieldset wrapper with legend and bordered or filled framing.',
    related: ['Paper', 'TextInput', 'Card', 'Divider'],
  },
  FileInput: {
    summary: 'Form-wrapped file picker styled like TextInput with clearable selected file names.',
    related: ['FileButton', 'Dropzone', 'TextInput'],
  },
  FileButton: {
    summary: 'Headless file-picker trigger that lets any Button or ActionIcon open the OS file dialog.',
    related: ['FileInput', 'Dropzone', 'Button'],
  },
  Dropzone: {
    summary: 'Drag-and-drop and click-to-browse file upload area with MIME type and size validation.',
    related: ['FileInput', 'FileButton', 'Progress', 'Alert'],
  },

  // Dates
  Calendar: {
    summary: 'Interactive multi-level calendar view for browsing days, months, and years.',
    related: ['DatePicker', 'MonthPicker', 'YearPicker', 'DatePickerInput'],
  },
  MonthPicker: {
    summary: 'Inline month selector supporting single, multiple, or range selection.',
    related: ['YearPicker', 'DatePicker', 'Calendar', 'DatePickerInput'],
  },
  YearPicker: {
    summary: 'Inline decade/year grid selector supporting single, multiple, or range selection.',
    related: ['MonthPicker', 'DatePicker', 'Calendar', 'DatePickerInput'],
  },
  DatePicker: {
    summary: 'Inline date selection widget for single dates, ranges, or multiple dates.',
    related: ['DatePickerInput', 'DateInput', 'Calendar', 'MonthPicker'],
  },
  DateInput: {
    summary: 'Typeable date field with parsing and an attached calendar popover.',
    related: ['DatePickerInput', 'DatePicker', 'TimeInput', 'Calendar'],
  },
  DatePickerInput: {
    summary: 'Popover date trigger paired with Calendar, alongside MonthPickerInput and YearPickerInput.',
    related: ['DateInput', 'DatePicker', 'Calendar', 'TimeInput'],
  },
  TimeInput: {
    summary: 'Native time-of-day input wrapped with Mikata labels, sizing, and validation.',
    related: ['DateInput', 'DatePickerInput', 'TextInput'],
  },

  // Data Display & Virtualization
  Table: {
    summary: 'Structured data table with declarative columns, sorting, custom cell renderers, and striping.',
    related: ['VirtualList', 'Pagination', 'Card', 'EmptyState'],
  },
  VirtualList: {
    summary: 'Windowed list renderer that keeps scrolling smooth across thousands of rows.',
    related: ['Table', 'ScrollArea', 'List', 'Tree'],
  },
  Tree: {
    summary: 'Expandable hierarchical node tree with keyboard navigation and selection.',
    related: ['Accordion', 'List', 'NavLink', 'VirtualList'],
  },
  Card: {
    summary: 'Framed content surface with optional header, footer, and edge-to-edge CardSection blocks.',
    related: ['Paper', 'EmptyState', 'Image', 'Accordion'],
  },
  EmptyState: {
    summary: 'Centered placeholder with icon, heading, explanation, and call-to-action for empty views.',
    related: ['Card', 'Alert', 'Skeleton', 'Table'],
  },
  Accordion: {
    summary: 'Vertically stacked disclosure panels for FAQs, settings groups, and progressive detail.',
    related: ['Collapse', 'Tabs', 'Tree', 'Spoiler'],
  },
  Timeline: {
    summary: 'Chronological vertical feed with status bullets, connectors, and active progression.',
    related: ['Stepper', 'List', 'Card', 'Badge'],
  },
  Spoiler: {
    summary: 'Clamps tall content to a max height with a smooth "Show more / Hide" toggle.',
    related: ['Collapse', 'Accordion', 'Text'],
  },
  Avatar: {
    summary: 'User profile image or monogram fallback, paired with overlapping AvatarGroup stacks.',
    related: ['Indicator', 'ThemeIcon', 'Image', 'Badge'],
  },
  Image: {
    summary: 'Responsive image element with radius, object-fit, and fallback handling.',
    related: ['BackgroundImage', 'AspectRatio', 'Avatar', 'Card'],
  },
  BackgroundImage: {
    summary: 'Container that paints a cover background image behind foreground overlay content.',
    related: ['Image', 'AspectRatio', 'Overlay', 'Card'],
  },
  Highlight: {
    summary: 'Automatically highlights matching search substrings inside body text.',
    related: ['Mark', 'Text', 'Autocomplete', 'Spotlight'],
  },

  // Navigation
  Tabs: {
    summary: 'Tabbed interface for switching between sibling panels in the same view.',
    related: ['SegmentedControl', 'Accordion', 'Stepper', 'NavLink'],
  },
  Menu: {
    summary: 'Dropdown command list anchored to a trigger with keyboard navigation and dividers.',
    related: ['Popover', 'Select', 'ActionIcon', 'Spotlight'],
  },
  Pagination: {
    summary: 'Page-number navigation bar with sibling/boundary controls for tables and feeds.',
    related: ['Table', 'Stepper', 'Breadcrumb', 'Tabs'],
  },
  SegmentedControl: {
    summary: 'Sliding pill switcher for choosing one of 2–5 mutually exclusive views or modes.',
    related: ['Tabs', 'Radio', 'ButtonGroup', 'Chip'],
  },
  Breadcrumb: {
    summary: 'Hierarchical path trail showing the user’s location inside nested routes.',
    related: ['NavLink', 'Anchor', 'Tabs', 'Pagination'],
  },
  NavLink: {
    summary: 'Sidebar navigation row with icons, descriptions, active styling, and nested children.',
    related: ['AppShell', 'Breadcrumb', 'Tabs', 'Menu'],
  },
  Stepper: {
    summary: 'Multi-step progress header and content flow for wizards and onboarding.',
    related: ['Timeline', 'Tabs', 'Pagination', 'Progress'],
  },

  // Overlays & Behavior
  Modal: {
    summary: 'Focus-trapped dialog layered above the page with backdrop, Escape dismissal, and scroll lock.',
    related: ['ConfirmModal', 'Drawer', 'Popover', 'Spotlight'],
  },
  ConfirmModal: {
    summary: 'Ready-made confirmation dialog (and imperative `confirmDialog()`) for destructive or risky actions.',
    related: ['Modal', 'Drawer', 'Alert', 'Button'],
  },
  Drawer: {
    summary: 'Slide-in side panel anchored to any viewport edge for filters, details, and mobile nav.',
    related: ['Modal', 'AppShell', 'Burger', 'Popover'],
  },
  Spotlight: {
    summary: 'Command-palette search modal (Ctrl/Cmd+K) driven by `createSpotlight()`.',
    related: ['Modal', 'Menu', 'Kbd', 'Highlight'],
  },
  Popover: {
    summary: 'Floating panel anchored to a trigger element for compact forms, filters, or pickers.',
    related: ['Menu', 'HoverCard', 'Tooltip', 'Modal'],
  },
  Tooltip: {
    summary: 'Short floating label shown on hover or focus to clarify icon buttons and controls.',
    related: ['HoverCard', 'Popover', 'ActionIcon', 'Kbd'],
  },
  HoverCard: {
    summary: 'Rich preview card revealed on hover over a user handle, link, or entity.',
    related: ['Popover', 'Tooltip', 'Card', 'Avatar'],
  },
  Overlay: {
    summary: 'Semi-transparent or blurred backdrop layer for custom covers and disabled regions.',
    related: ['LoadingOverlay', 'Modal', 'BackgroundImage', 'Affix'],
  },
  Affix: {
    summary: 'Portals floating controls (such as scroll-to-top buttons) to a fixed viewport corner.',
    related: ['Overlay', 'Popover', 'Button', 'Drawer'],
  },
  Collapse: {
    summary: 'Smoothly animates vertical expand and collapse of any conditional region.',
    related: ['Accordion', 'Spoiler', 'Drawer'],
  },
};
