import type { MikataBaseProps, MikataColor, MikataSize, ClassNamesInput } from '../../types';

export type RadioGroupParts = 'root' | 'label' | 'description' | 'items' | 'error';

export interface RadioGroupOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface RadioGroupProps extends MikataBaseProps {
  /** Shared radio input name (auto-generated if omitted) */
  name?: string;
  /** Group legend label */
  label?: string | Node;
  /** Group helper description */
  description?: string | Node;
  /** Validation error message or reactive getter */
  error?: string | Node | boolean | (() => string | Node | boolean | undefined);
  /** Show required asterisk */
  required?: boolean;
  /** Options rendered as Radios */
  options: RadioGroupOption[];
  /** Controlled selected value */
  value?: string;
  /** Uncontrolled initial selected value */
  defaultValue?: string;
  /** Called when the selected radio changes */
  onChange?: (value: string) => void;
  /** Layout direction (default: 'vertical') */
  orientation?: 'vertical' | 'horizontal';
  /** Shared size for radio items */
  size?: MikataSize;
  /** Shared color for radio items */
  color?: MikataColor;
  /** Disable all radio items in the group */
  disabled?: boolean;
  classNames?: ClassNamesInput<RadioGroupParts>;
}
