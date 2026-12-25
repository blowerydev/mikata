import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { GridProps } from './Grid.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './Grid.css';

export function Grid(userProps: GridProps = {}): HTMLElement {
  const props = useProps<GridProps>('Grid', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-grid', props.class);
    });
    renderEffect(() => {
      el.style.gridTemplateColumns = `repeat(${props.columns ?? 12}, 1fr)`;
    });
    renderEffect(() => {
      if (props.gap) el.dataset.gap = props.gap;
      else delete el.dataset.gap;
    });

    appendChildren(el, props.children);

    assignRef(props.ref, el);
  });
}
