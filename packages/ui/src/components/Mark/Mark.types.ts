import type { MikataColor, MikataBaseProps, MikataContent } from '../../types';

export interface MarkProps extends MikataBaseProps {
  color?: MikataColor;
  children?: MikataContent;
}
