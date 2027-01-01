import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { ContainerProps } from './Container.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './Container.css';

export function Container(userProps: ContainerProps = {}): HTMLElement {
  const props = useProps<ContainerProps>('Container', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-container', props.class);
    });

    renderEffect(() => {
      if (props.fluid) {
        delete el.dataset.size;
        el.dataset.fluid = '';
      } else {
        delete el.dataset.fluid;
        el.dataset.size = props.size ?? 'lg';
      }
    });

    appendChildren(el, () => props.children);

    assignRef(props.ref, el);
  });
}
