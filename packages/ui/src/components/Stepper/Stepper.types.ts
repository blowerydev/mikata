import type { MikataBaseProps, MikataSize, MikataColor, ClassNamesInput, MikataContent } from '../../types';

export type StepperParts =
  | 'root'
  | 'steps'
  | 'step'
  | 'stepIcon'
  | 'stepBody'
  | 'stepLabel'
  | 'stepDescription'
  | 'separator'
  | 'content';

export interface StepperStep {
  label?: string | Node;
  description?: string | Node;
  icon?: Node;
  /** Content to show when this step is active */
  children?: MikataContent;
  /** If true, step is displayed as error */
  error?: boolean;
}

export interface StepperProps extends MikataBaseProps {
  steps: StepperStep[];
  /** Active step index */
  active: number;
  /** Called with the step index when a step is clicked */
  onStepClick?: (index: number) => void;
  /** Make steps clickable (default true). Has no effect without `onStepClick`. */
  allowStepClick?: boolean;
  orientation?: 'horizontal' | 'vertical';
  size?: MikataSize;
  color?: MikataColor;
  /** Content to show after the last step is complete */
  completedContent?: MikataContent;
  classNames?: ClassNamesInput<StepperParts>;
}
