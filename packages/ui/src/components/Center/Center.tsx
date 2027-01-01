import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { CenterProps } from './Center.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './Center.css';

export function Center(userProps: CenterProps = {}): HTMLElement {
  const props = useProps<CenterProps>('Center', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-center', props.class, props.classNames?.root);
    });
    renderEffect(() => {
      if (props.inline) el.dataset.inline = '';
      else delete el.dataset.inline;
    });

    appendChildren(el, () => props.children);

    assignRef(props.ref, el);
  });
}
