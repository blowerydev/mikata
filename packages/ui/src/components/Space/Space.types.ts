import type { MikataSize, MikataBaseProps } from '../../types';

export interface SpaceProps extends MikataBaseProps {
  /** Legacy vertical spacing preset (default: 'md' when `h` and `w` are unset) */
  size?: MikataSize;
  /** Explicit vertical height (MikataSize token, pixels, or CSS length) */
  h?: MikataSize | number | string;
  /** Explicit horizontal width (MikataSize token, pixels, or CSS length) */
  w?: MikataSize | number | string;
}
