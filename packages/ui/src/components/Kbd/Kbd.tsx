import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { KbdProps } from './Kbd.types';
import { useProps } from '../../theme/component-defaults';
import './Kbd.css';

export function Kbd(userProps: KbdProps = {}): HTMLElement {
  const props = useProps<KbdProps>('Kbd', userProps);
  return adoptElement<HTMLElement>('kbd', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-kbd', props.class);
    });
    renderEffect(() => { el.dataset.size = props.size ?? 'sm'; });

    renderEffect(() => {
      const c = props.children;
      if (c == null) el.textContent = '';
      else if (typeof c === 'string') el.textContent = c;
      else el.replaceChildren(c);
    });

    assignRef(props.ref, el);
  });
}
