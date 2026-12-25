import type { MikataBaseProps } from '../../types';

export interface FileButtonProps {
  /** Receives the hidden file input */
  ref?: MikataBaseProps['ref'];
  /** The trigger button/element. Called with an onClick handler that opens the picker. */
  children: (open: () => void) => Node;
  /** Called with selected file(s) */
  onChange: (files: File | File[] | null) => void;
  /** accept attr: MIME types */
  accept?: string;
  /** Allow multiple file selection */
  multiple?: boolean;
  /** Capture (camera etc.) */
  capture?: boolean | 'user' | 'environment';
  /** Disable input */
  disabled?: boolean;
  /** name attr for form submission */
  name?: string;
  /** form attr */
  form?: string;
  /** Receives a function that clears the input. Call it so the same file can trigger onChange again. */
  resetRef?: { current: (() => void) | null };
}
