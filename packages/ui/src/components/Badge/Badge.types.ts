import type { MikataSize, MikataColor, MikataBaseProps, MikataContent } from '../../types';

export type BadgeVariant = 'filled' | 'light' | 'outline' | 'dot';

export interface BadgeProps extends MikataBaseProps {
  variant?: BadgeVariant;
  size?: MikataSize;
  color?: MikataColor;
  /** Text, nodes, or a mix */
  children?: MikataContent;
}
