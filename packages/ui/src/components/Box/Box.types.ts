import type { MikataBaseProps, MikataContent } from '../../types';

export interface BoxProps extends MikataBaseProps {
  component?: string;
  children?: MikataContent;
}
