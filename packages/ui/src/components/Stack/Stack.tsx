import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { StackProps } from './Stack.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './Stack.css';

export function Stack(userProps: StackProps = {}): HTMLElement {
  const props = useProps<StackProps>('Stack', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-stack', props.classNames?.root, props.class);
    });

    renderEffect(() => {
      if (props.direction) el.dataset.direction = props.direction;
      else delete el.dataset.direction;
    });
    renderEffect(() => {
      if (props.gap) el.dataset.gap = props.gap;
      else delete el.dataset.gap;
    });
    renderEffect(() => {
      if (props.wrap) el.dataset.wrap = '';
      else delete el.dataset.wrap;
    });
    renderEffect(() => { el.style.alignItems = props.align ?? ''; });
    renderEffect(() => { el.style.justifyContent = props.justify ?? ''; });

    appendChildren(el, () => props.children);

    assignRef(props.ref, el);
  });
}
