import type { MikataSize, MikataBaseProps, ClassNamesInput } from '../../types';

export type CardParts = 'root' | 'header' | 'body' | 'footer';

export interface CardProps extends MikataBaseProps {
  shadow?: MikataSize | 'none';
  padding?: MikataSize | 'none';
  radius?: MikataSize | 'full';
  withBorder?: boolean;
  /** Enable interactive hover elevation and pointer/keyboard focus styles */
  interactive?: boolean;
  onClick?: (e: MouseEvent) => void;
  classNames?: ClassNamesInput<CardParts>;
  children?: Node | Node[] | string;
  header?: Node | string;
  footer?: Node | string;
}

export interface CardSectionProps extends MikataBaseProps {
  /** Add top and/or bottom subtle border separating the section */
  withBorder?: boolean;
  /** Inherit the parent Card's horizontal padding inside the full-bleed band */
  inheritPadding?: boolean;
  children?: Node | Node[] | string;
}
