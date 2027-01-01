import type { MikataSize, MikataBaseProps, MikataContent } from '../../types';

export interface BackgroundImageProps extends MikataBaseProps {
  src: string;
  radius?: MikataSize | 'full' | number;
  children?: MikataContent;
}
