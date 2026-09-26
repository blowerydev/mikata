import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { assignRef } from '../../utils/merge-refs';
import type { LoaderProps } from './Loader.types';
import './Loader.css';

export function Loader(userProps: LoaderProps = {}): HTMLElement {
  const props = useProps<LoaderProps>('Loader', userProps);

  return adoptElement<HTMLElement>('span', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-loader', props.class);
    });
    el.setAttribute('role', 'status');
    renderEffect(() => { el.dataset.size = props.size ?? 'md'; });
    renderEffect(() => {
      if (props.color) el.dataset.color = props.color;
      else delete el.dataset.color;
    });

    adoptElement<HTMLElement>('span', (srText) => {
      srText.className = 'mkt-loader__sr-only';
      srText.textContent = 'Loading...';
    });

    assignRef(props.ref, el);
  });
}
