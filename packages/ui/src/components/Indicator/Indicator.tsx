import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { IndicatorProps } from './Indicator.types';
import { useProps } from '../../theme/component-defaults';
import './Indicator.css';

export function Indicator(userProps: IndicatorProps = {}): HTMLElement {
  const props = useProps<IndicatorProps>('Indicator', userProps);

  const disabled = props.disabled;
  const label = props.label;

  return adoptElement<HTMLElement>('span', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-indicator', props.class, props.classNames?.root);
    });
    renderEffect(() => {
      if (props.inline) root.dataset.inline = '';
      else delete root.dataset.inline;
    });

    appendChildren(root, () => props.children, disabled ? 0 : 1);

    if (!disabled) {
      adoptElement<HTMLSpanElement>('span', (indicator) => {
        renderEffect(() => {
          indicator.className = mergeClasses('mkt-indicator__indicator', props.classNames?.indicator);
        });
        renderEffect(() => { indicator.dataset.position = props.position ?? 'top-end'; });
        renderEffect(() => { indicator.dataset.color = props.color ?? 'primary'; });
        renderEffect(() => {
          if (props.processing) indicator.dataset.processing = '';
          else delete indicator.dataset.processing;
        });
        renderEffect(() => {
          indicator.style.setProperty('--_indicator-size', `${props.size ?? 10}px`);
        });
        renderEffect(() => {
          indicator.style.setProperty('--_indicator-offset', `${props.offset ?? 0}px`);
        });
        renderEffect(() => {
          const radius = props.radius ?? 'full';
          if (typeof radius === 'number') {
            indicator.style.borderRadius = `${radius}px`;
            delete indicator.dataset.radius;
          } else {
            indicator.style.borderRadius = '';
            indicator.dataset.radius = radius;
          }
        });

        if (label != null) {
          indicator.dataset.withLabel = '';
          renderEffect(() => {
            const l = props.label;
            if (l == null) indicator.replaceChildren();
            else if (l instanceof Node) indicator.replaceChildren(l);
            else indicator.textContent = String(l);
          });
        }
      });
    }

    assignRef(props.ref, root);
  });
}
