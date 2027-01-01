import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { Loader } from '../Loader';
import { assignRef } from '../../utils/merge-refs';
import type { ActionIconProps } from './ActionIcon.types';
import './ActionIcon.css';

export function ActionIcon(userProps: ActionIconProps = {}): HTMLButtonElement {
  const props = useProps<ActionIconProps>('ActionIcon', userProps);

  return adoptElement<HTMLButtonElement>('button', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-action-icon', props.class);
    });
    el.setAttribute('type', 'button');

    renderEffect(() => { el.dataset.variant = props.variant ?? 'subtle'; });
    renderEffect(() => { el.dataset.size = (props.size as string) ?? 'md'; });
    renderEffect(() => { el.dataset.color = props.color ?? 'primary'; });

    renderEffect(() => {
      const aria = props['aria-label'];
      if (aria) el.setAttribute('aria-label', aria);
      else el.removeAttribute('aria-label');
    });

    renderEffect(() => {
      const loading = !!props.loading;
      el.disabled = !!props.disabled || loading;
      if (loading) {
        el.dataset.loading = '';
        el.setAttribute('aria-busy', 'true');
      } else {
        delete el.dataset.loading;
        el.removeAttribute('aria-busy');
      }
    });

    const onClick = props.onClick;
    if (onClick) el.addEventListener('click', onClick);

    assignRef(props.ref, el);

    // The loader slot below always follows the children.
    appendChildren(el, () => props.children, 1);

    // Loader slot: always in the tree so SSR/hydration structure stays
    // stable and toggling `loading` reactively works cleanly.
    adoptElement<HTMLSpanElement>('span', (loaderWrap) => {
      loaderWrap.className = 'mkt-action-icon__loader';
      renderEffect(() => {
        loaderWrap.replaceChildren();
        if (props.loading) {
          loaderWrap.appendChild(
            Loader({
              size: props.size ?? 'md',
              color: 'currentColor',
            }),
          );
        }
      });
      renderEffect(() => { loaderWrap.hidden = !props.loading; });
    });
  });
}
