import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { FieldsetProps } from './Fieldset.types';
import { useProps } from '../../theme/component-defaults';
import './Fieldset.css';

export function Fieldset(userProps: FieldsetProps = {}): HTMLFieldSetElement {
  const props = useProps<FieldsetProps>('Fieldset', userProps);

  const legend = props.legend;

  return adoptElement<HTMLFieldSetElement>('fieldset', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-fieldset', props.class, props.classNames?.root);
    });
    renderEffect(() => { el.dataset.variant = props.variant ?? 'default'; });
    renderEffect(() => { el.disabled = !!props.disabled; });

    if (legend != null) {
      adoptElement<HTMLLegendElement>('legend', (legendEl) => {
        renderEffect(() => {
          legendEl.className = mergeClasses('mkt-fieldset__legend', props.classNames?.legend);
        });
        if (legend instanceof Node) {
          if (legend.parentNode !== legendEl) legendEl.appendChild(legend);
        } else if (legendEl.textContent !== legend) {
          legendEl.textContent = legend;
        }
      });
    }

    const children = props.children;
    if (children) {
      if (Array.isArray(children)) {
        for (const c of children) if (c.parentNode !== el) el.appendChild(c);
      } else if (children.parentNode !== el) {
        el.appendChild(children);
      }
    }

    assignRef(props.ref, el);
  });
}
