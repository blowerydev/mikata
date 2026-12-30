import type { MikataBaseProps, MikataSize, ClassNamesInput } from '../../types';

export type EmptyStateParts = 'root' | 'icon' | 'title' | 'description' | 'action';
export type EmptyStateVariant = 'default' | 'subtle' | 'bordered';

export interface EmptyStateProps extends MikataBaseProps {
  /** Optional icon or illustration rendered above the title */
  icon?: Node;
  /** Primary heading explaining the empty state */
  title?: string | Node;
  /** Supporting explanation or guidance */
  description?: string | Node;
  /** Optional primary/secondary action controls */
  action?: Node | (() => Node);
  /** Visual padding & typography scale (default: 'md') */
  size?: MikataSize;
  /** Surface variant (default: 'default') */
  variant?: EmptyStateVariant;
  classNames?: ClassNamesInput<EmptyStateParts>;
}
