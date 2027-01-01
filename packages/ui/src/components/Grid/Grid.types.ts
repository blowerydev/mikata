import type { MikataSize, MikataBaseProps, MikataContent } from '../../types';

export interface GridProps extends MikataBaseProps {
  /** Number of equal columns (default: 12) */
  columns?: number;
  /** Gap between grid cells */
  gap?: MikataSize;
  /** Vertical alignment of items */
  align?: 'stretch' | 'start' | 'center' | 'end';
  children?: MikataContent;
}

export interface GridColProps extends MikataBaseProps {
  /** Number of columns this cell spans (default: 1) */
  span?: number | 'auto';
  /** Number of leading columns to offset before this cell */
  offset?: number;
  /** Explicit CSS flex/grid order */
  order?: number;
  children?: MikataContent;
}
