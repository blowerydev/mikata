import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { AspectRatioProps } from './AspectRatio.types';
import { useProps } from '../../theme/component-defaults';
import './AspectRatio.css';

export function AspectRatio(userProps: AspectRatioProps = {}): HTMLElement {
  const props = useProps<AspectRatioProps>('AspectRatio', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-aspect-ratio', props.class, props.classNames?.root);
    });
    renderEffect(() => {
      el.style.setProperty('--_ratio', String(props.ratio ?? 1));
    });

    appendChildren(el, () => props.children);

    assignRef(props.ref, el);
  });
}
