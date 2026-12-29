import type { MikataBaseProps, MikataSize, ClassNamesInput } from '../../types';
import type { LoaderProps } from '../Loader/Loader.types';

export type LoadingOverlayParts = 'root' | 'overlay' | 'loader';

export interface LoadingOverlayProps extends MikataBaseProps {
  /** Whether the overlay is visible */
  visible?: boolean;
  /** Z-index override */
  zIndex?: number | string;
  /** Backdrop blur in pixels (alias for `blur`) */
  overlayBlur?: number;
  /** Backdrop blur in pixels (matches `Overlay.blur`) */
  blur?: number;
  /** Backdrop opacity 0–1 (matches `Overlay.opacity`) */
  opacity?: number;
  /** Backdrop background color (matches `Overlay.color`) */
  color?: string;
  /** Border radius matching the covered container */
  radius?: MikataSize;
  /** Props passed to the Loader */
  loaderProps?: LoaderProps;
  classNames?: ClassNamesInput<LoadingOverlayParts>;
}
