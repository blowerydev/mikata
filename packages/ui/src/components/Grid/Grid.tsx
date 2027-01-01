import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { GridColProps, GridProps } from './Grid.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './Grid.css';

export function GridCol(userProps: GridColProps = {}): HTMLElement {
  const props = useProps<GridColProps>('GridCol', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-grid__col', props.class);
    });
    renderEffect(() => {
      const span = props.span;
      const offset = props.offset;
      if (offset != null && offset > 0) {
        const start = offset + 1;
        el.style.gridColumn = span === 'auto' ? `${start} / auto` : `${start} / span ${span ?? 1}`;
      } else if (span === 'auto') {
        el.style.gridColumn = 'auto';
      } else if (span != null) {
        el.style.gridColumn = `span ${span} / span ${span}`;
      } else {
        el.style.gridColumn = '';
      }
    });
    renderEffect(() => {
      if (props.order != null) el.style.order = String(props.order);
      else el.style.order = '';
    });

    appendChildren(el, () => props.children);
    assignRef(props.ref, el);
  });
}

export function Grid(userProps: GridProps = {}): HTMLElement {
  const props = useProps<GridProps>('Grid', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-grid', props.class);
    });
    renderEffect(() => {
      el.style.gridTemplateColumns = `repeat(${props.columns ?? 12}, minmax(0, 1fr))`;
    });
    renderEffect(() => {
      if (props.gap) el.dataset.gap = props.gap;
      else delete el.dataset.gap;
    });
    renderEffect(() => {
      if (props.align) el.style.alignItems = props.align;
      else el.style.alignItems = '';
    });

    appendChildren(el, () => props.children);

    assignRef(props.ref, el);
  });
}
