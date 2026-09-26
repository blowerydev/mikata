import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { MarkProps } from './Mark.types';
import { useProps } from '../../theme/component-defaults';
import './Mark.css';

export function Mark(userProps: MarkProps = {}): HTMLElement {
  const props = useProps<MarkProps>('Mark', userProps);

  return adoptElement<HTMLElement>('mark', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-mark', props.class);
    });
    renderEffect(() => { el.dataset.color = props.color ?? 'yellow'; });

    const children = props.children;
    if (children != null) {
      if (typeof children === 'string') {
        if (el.textContent !== children) el.textContent = children;
      } else if (children.parentNode !== el) {
        el.appendChild(children);
      }
    }

    assignRef(props.ref, el);
  });
}
