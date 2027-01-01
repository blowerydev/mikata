import type { MikataColor, MikataBaseProps, ClassNamesInput, MikataContent } from '../../types';

export type NotificationParts = 'root' | 'title' | 'description' | 'icon' | 'loader' | 'close';

export interface NotificationProps extends MikataBaseProps {
  /** Notification title */
  title?: string | Node;
  /** Accent color */
  color?: MikataColor;
  /** Icon shown on the left */
  icon?: Node;
  /** Show loader instead of icon */
  loading?: boolean;
  /** Show the close button (default true). Only rendered when `onClose` is set. */
  withCloseButton?: boolean;
  /** Draw a 1px border instead of the drop shadow */
  withBorder?: boolean;
  /** Called when close button is clicked */
  onClose?: () => void;
  classNames?: ClassNamesInput<NotificationParts>;
  children?: MikataContent;
}
