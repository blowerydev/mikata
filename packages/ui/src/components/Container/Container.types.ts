import type { MikataBaseProps, MikataContent } from '../../types';

export type ContainerSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface ContainerProps extends MikataBaseProps {
  size?: ContainerSize;
  fluid?: boolean;
  children?: MikataContent;
}
