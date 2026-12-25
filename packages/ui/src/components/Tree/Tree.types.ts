import type { MikataBaseProps, ClassNamesInput } from '../../types';

export type TreeParts = 'root' | 'node' | 'nodeLabel' | 'nodeChildren' | 'expander';

export interface TreeNode {
  value: string;
  label: string | Node;
  children?: TreeNode[];
}

export interface TreeProps extends MikataBaseProps {
  data: TreeNode[];
  /** Initially expanded node values */
  defaultExpanded?: string[];
  /** Called when any node is clicked or activated with Enter/Space; parent nodes also toggle */
  onSelect?: (value: string, node: TreeNode) => void;
  /** Selected node value (highlighted). Applied at initial render; later changes are not tracked. */
  selected?: string;
  classNames?: ClassNamesInput<TreeParts>;
}
