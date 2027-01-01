import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren, readContent } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { ColorSwatchProps } from './ColorSwatch.types';
import { useProps } from '../../theme/component-defaults';
import './ColorSwatch.css';

export function ColorSwatch(userProps: ColorSwatchProps): HTMLElement {
  const props = useProps<ColorSwatchProps>('ColorSwatch', userProps);
  // The tag (button vs div) is fixed at setup - `onClick` presence
  // decides once.
  const onClick = props.onClick;
  const tag = onClick ? 'button' : 'div';

  return adoptElement<HTMLElement>(tag, (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-color-swatch', props.class);
    });

    renderEffect(() => {
      const size = props.size ?? 25;
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
    });

    renderEffect(() => {
      if (props.withShadow) el.dataset.shadow = '';
      else delete el.dataset.shadow;
    });

    renderEffect(() => {
      const radius = props.radius ?? 'full';
      if (typeof radius === 'number') {
        delete el.dataset.radius;
        el.style.borderRadius = `${radius}px`;
      } else {
        el.style.borderRadius = '';
        el.dataset.radius = radius;
      }
    });

    adoptElement<HTMLSpanElement>('span', (inner) => {
      inner.className = 'mkt-color-swatch__color';
      renderEffect(() => { inner.style.backgroundColor = props.color; });
    });

    adoptElement<HTMLSpanElement>('span', (overlay) => {
      overlay.className = 'mkt-color-swatch__overlay';
    });

    if (onClick) el.addEventListener('click', onClick as EventListener);

    // Read before the element it goes into exists, so it can't be adopted.
    const children = readContent(() => props.children);
    if (children != null && children !== '') {
      adoptElement<HTMLSpanElement>('span', (inner2) => {
        inner2.className = 'mkt-color-swatch__children';
        appendChildren(inner2, children);
      });
    }

    assignRef(props.ref, el);
  });
}
