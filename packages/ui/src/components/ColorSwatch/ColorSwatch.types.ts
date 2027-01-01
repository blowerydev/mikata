import type { MikataBaseProps, MikataContent } from '../../types';

export interface ColorSwatchProps extends MikataBaseProps {
  /** The color to display (any valid CSS color) */
  color: string;
  /** Size in pixels */
  size?: number;
  /** Radius - number = pixels, string = CSS token, 'full' = round */
  radius?: number | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
  /** Add a subtle inset outline around the swatch */
  withShadow?: boolean;
  onClick?: (e: MouseEvent) => void;
  children?: MikataContent;
}
