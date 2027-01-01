import type { MikataBaseProps, MikataContent } from '../../types';

export interface ButtonGroupProps extends MikataBaseProps {
  orientation?: 'horizontal' | 'vertical';
  children?: MikataContent;
}
