import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { ButtonGroupProps } from './ButtonGroup.types';
import { useProps } from '../../theme/component-defaults';
import './ButtonGroup.css';

export function ButtonGroup(userProps: ButtonGroupProps = {}): HTMLDivElement {
  const props = useProps<ButtonGroupProps>('ButtonGroup', userProps);

  return adoptElement<HTMLDivElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-button-group', props.class);
    });
    el.setAttribute('role', 'group');
    renderEffect(() => { el.dataset.orientation = props.orientation ?? 'horizontal'; });

    const children = props.children;
    if (children) {
      if (Array.isArray(children)) {
        for (const c of children) if (c.parentNode !== el) el.appendChild(c);
      } else if (children.parentNode !== el) {
        el.appendChild(children);
      }
    }

    assignRef(props.ref, el);
  });
}
