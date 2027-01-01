import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren, readContent } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { OverlayProps } from './Overlay.types';
import { useProps } from '../../theme/component-defaults';
import './Overlay.css';

export function Overlay(userProps: OverlayProps = {}): HTMLDivElement {
  const props = useProps<OverlayProps>('Overlay', userProps);

  // Read before the element it goes into exists, so it can't be adopted.
  const children = readContent(() => props.children);
  const onClick = props.onClick;

  return adoptElement<HTMLDivElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-overlay', props.class);
    });
    renderEffect(() => {
      if (props.fixed) el.dataset.fixed = '';
      else delete el.dataset.fixed;
    });
    renderEffect(() => { el.style.setProperty('--_overlay-color', props.color ?? '#000'); });
    renderEffect(() => { el.style.setProperty('--_overlay-opacity', String(props.opacity ?? 0.6)); });
    renderEffect(() => {
      const blur = props.blur ?? 0;
      if (blur) el.style.setProperty('--_overlay-blur', `${blur}px`);
      else el.style.removeProperty('--_overlay-blur');
    });
    renderEffect(() => {
      const z = props.zIndex;
      if (z != null) el.style.zIndex = typeof z === 'number' ? String(z) : z;
      else el.style.zIndex = '';
    });
    renderEffect(() => {
      const r = props.radius;
      if (r != null) el.style.borderRadius = typeof r === 'number' ? `${r}px` : r;
      else el.style.borderRadius = '';
    });

    if (children != null && children !== '') {
      adoptElement<HTMLDivElement>('div', (content) => {
        content.className = 'mkt-overlay__content';
        appendChildren(content, children);
      });
    }

    if (onClick) el.addEventListener('click', (e) => onClick(e as MouseEvent));

    assignRef(props.ref, el);
  });
}
