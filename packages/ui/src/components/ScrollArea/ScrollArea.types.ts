import type { MikataBaseProps, ClassNamesInput, MikataContent } from '../../types';

export type ScrollAreaParts = 'root' | 'viewport' | 'scrollbar' | 'thumb';

export interface ScrollAreaProps extends MikataBaseProps {
  /**
   * When the scrollbar shows: `'hover'` (default) while the area is hovered,
   * `'scroll'` while it scrolls, `'auto'` when the content overflows, `'always'`
   * even when it doesn't.
   */
  type?: 'always' | 'auto' | 'hover' | 'scroll';
  /** Scrollbar thickness in pixels (default 10). Firefox always uses a thin scrollbar. */
  scrollbarSize?: number;
  /** Which direction to scroll */
  direction?: 'vertical' | 'horizontal' | 'both';
  /** Height of the viewport (CSS value) */
  height?: string | number;
  /** Width of the viewport */
  width?: string | number;
  /** Keep space for the scrollbar, so the content doesn't move when one appears */
  offsetScrollbars?: boolean;
  classNames?: ClassNamesInput<ScrollAreaParts>;
  children: MikataContent;
  onScrollPositionChange?: (pos: { x: number; y: number }) => void;
}
