import type { MikataBaseProps, MikataSize, ClassNamesInput, MikataContent } from '../../types';

export type AppShellParts =
  | 'root'
  | 'header'
  | 'footer'
  | 'navbar'
  | 'aside'
  | 'main';

export interface AppShellSection {
  /** Content for this section */
  children: MikataContent;
  /** Width/height in pixels or CSS length (default: 60 for header/footer, 260 for navbar/aside) */
  size?: number | string;
  /** Whether this section is collapsed (accepts a reactive getter); `collapseRemoves` controls the effect */
  collapsed?: boolean | (() => boolean);
  /** Optional slim rail width/height when collapsed (e.g. 56) instead of hiding completely */
  collapsedSize?: number | string;
  /** If true (default), collapsing removes the section and its space. If false, the section is hidden but its space is kept. */
  collapseRemoves?: boolean;
  /** Accessible landmark label */
  'aria-label'?: string;
}

export interface AppShellProps extends MikataBaseProps {
  /** Top bar */
  header?: AppShellSection;
  /** Bottom bar */
  footer?: AppShellSection;
  /** Left sidebar */
  navbar?: AppShellSection;
  /** Right sidebar */
  aside?: AppShellSection;
  /** Main content */
  children: MikataContent;
  /** Optional padding for the main area (accepts MikataSize tokens xs–xl or CSS lengths) */
  padding?: MikataSize | number | string;
  /** Responsive mobile breakpoint in px below which navbar overlays content (default: 768) */
  breakpoint?: number;
  classNames?: ClassNamesInput<AppShellParts>;
}
