import type { MikataSize, MikataColor, MikataBaseProps, MikataContent } from '../../types';

export interface AnchorProps extends MikataBaseProps {
  href?: string;
  target?: string;
  underline?: 'always' | 'hover' | 'never';
  color?: MikataColor;
  size?: MikataSize;
  children?: MikataContent;
}
