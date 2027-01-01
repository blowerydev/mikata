import type { MikataColor, MikataBaseProps, MikataContent } from '../../types';

export interface CodeProps extends MikataBaseProps {
  /** Render as a block-level <pre> instead of inline */
  block?: boolean;
  /** Background/text color palette */
  color?: MikataColor;
  children?: MikataContent;
}
