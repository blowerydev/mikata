import type { MikataSize, MikataBaseProps, ClassNamesInput } from '../../types';
import type { InputWrapperParts } from '../_internal/InputWrapper.types';

export type TextInputParts = InputWrapperParts | 'input';

export interface TextInputProps extends MikataBaseProps {
  /** Native input type. Default: `'text'`. Use `PasswordInput` for passwords. */
  type?: 'text' | 'email' | 'search' | 'tel' | 'url';
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  label?: string | Node;
  description?: string | Node;
  error?: string | Node | (() => string | Node | null | undefined);
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  autoComplete?: string;
  maxLength?: number;
  size?: MikataSize;
  leftSection?: Node;
  rightSection?: Node;
  leftSectionWidth?: string;
  rightSectionWidth?: string;
  leftSectionPointerEvents?: 'none' | 'all' | 'auto';
  rightSectionPointerEvents?: 'none' | 'all' | 'auto';
  onInput?: (e: InputEvent & { currentTarget: HTMLInputElement }) => void;
  onChange?: (e: Event & { currentTarget: HTMLInputElement }) => void;
  onBlur?: (e: FocusEvent & { currentTarget: HTMLInputElement }) => void;
  'aria-invalid'?: boolean;
  classNames?: ClassNamesInput<TextInputParts>;
}
