import type { MikataBaseProps, MikataContent } from '../../types';

export interface AffixProps extends MikataBaseProps {
  position?: {
    top?: number | string;
    right?: number | string;
    bottom?: number | string;
    left?: number | string;
  };
  /** Z-index (defaults to --mkt-z-sticky) */
  zIndex?: number;
  /** Text, nodes, or a mix */
  children?: MikataContent;
}
