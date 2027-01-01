import type { MikataBaseProps, MikataContent } from '../../types';

export type TitleOrder = 1 | 2 | 3 | 4 | 5 | 6;

export interface TitleProps extends MikataBaseProps {
  order?: TitleOrder;
  /** Text, nodes, or a mix */
  children?: MikataContent;
}
