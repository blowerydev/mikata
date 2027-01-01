import type { MikataSize, MikataBaseProps, MikataContent } from '../../types';

export interface KbdProps extends MikataBaseProps {
  size?: MikataSize;
  /** Text, nodes, or a mix */
  children?: MikataContent;
}
