import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { SpaceProps } from './Space.types';
import { useProps } from '../../theme/component-defaults';
import './Space.css';

export function Space(userProps: SpaceProps = {}): HTMLElement {
  const props = useProps<SpaceProps>('Space', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-space', props.class);
    });
    renderEffect(() => { el.dataset.size = props.size ?? 'md'; });

    assignRef(props.ref, el);
  });
}
