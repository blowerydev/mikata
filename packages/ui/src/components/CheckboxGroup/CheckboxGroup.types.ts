import type { MikataBaseProps, MikataColor, MikataSize, ClassNamesInput } from '../../types';

export type CheckboxGroupParts = 'root' | 'label' | 'description' | 'items' | 'error';

export interface CheckboxGroupOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface CheckboxGroupProps extends MikataBaseProps {
  /** Group legend label */
  label?: string | Node;
  /** Group helper description */
  description?: string | Node;
  /** Validation error message or reactive getter */
  error?: string | Node | boolean | (() => string | Node | boolean | undefined);
  /** Show required asterisk */
  required?: boolean;
  /** Options rendered as Checkboxes */
  options: CheckboxGroupOption[];
  /** Controlled selected values */
  value?: string[];
  /** Uncontrolled initial selected values */
  defaultValue?: string[];
  /** Called when the selected values change */
  onChange?: (values: string[]) => void;
  /** Layout direction (default: 'vertical') */
  orientation?: 'vertical' | 'horizontal';
  /** Shared size for option checkboxes */
  size?: MikataSize;
  /** Shared color for option checkboxes */
  color?: MikataColor;
  /** Disable all options in the group */
  disabled?: boolean;
  classNames?: ClassNamesInput<CheckboxGroupParts>;
}
