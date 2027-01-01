import type { MikataSize, MikataColor, MikataBaseProps, MikataContent } from '../../types';

export interface TextProps extends MikataBaseProps {
  size?: MikataSize;
  weight?: 'normal' | 'medium' | 'semibold' | 'bold';
  color?: 'inherit' | 'dimmed' | MikataColor;
  truncate?: boolean;
  lineClamp?: number;
  inline?: boolean;
  component?: string;
  /** Text, nodes, or a mix */
  children?: MikataContent;
}
