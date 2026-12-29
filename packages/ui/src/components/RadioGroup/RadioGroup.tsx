import { effect, renderEffect, signal } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { uniqueId } from '../../utils/unique-id';
import { assignRef } from '../../utils/merge-refs';
import { useProps } from '../../theme/component-defaults';
import { Radio } from '../Radio';
import { hasError, resolveError } from '../_internal/field-aria';
import type { RadioGroupProps } from './RadioGroup.types';
import './RadioGroup.css';

export function RadioGroup(userProps: RadioGroupProps): HTMLFieldSetElement {
  const props = useProps<RadioGroupProps>('RadioGroup', userProps);
  const id = uniqueId('radio-group');
  const groupName = props.name ?? id;
  const [selected, setSelected] = signal<string | undefined>(props.value ?? props.defaultValue);

  effect(() => {
    if (props.value !== undefined) setSelected(props.value);
  });

  const pick = (val: string) => {
    if (props.value === undefined) setSelected(val);
    props.onChange?.(val);
  };

  return adoptElement<HTMLFieldSetElement>('fieldset', (root) => {
    root.setAttribute('role', 'radiogroup');
    renderEffect(() => {
      root.className = mergeClasses('mkt-radio-group', props.class, props.classNames?.root);
    });
    renderEffect(() => { root.dataset.orientation = props.orientation ?? 'vertical'; });
    renderEffect(() => { root.disabled = !!props.disabled; });
    renderEffect(() => {
      if (hasError(props.error)) root.setAttribute('aria-invalid', 'true');
      else root.removeAttribute('aria-invalid');
    });
    renderEffect(() => {
      const parts: string[] = [];
      if (props.description) parts.push(`${id}-description`);
      if (hasError(props.error)) parts.push(`${id}-error`);
      if (parts.length) root.setAttribute('aria-describedby', parts.join(' '));
      else root.removeAttribute('aria-describedby');
    });

    adoptElement<HTMLLegendElement>('legend', (legend) => {
      renderEffect(() => {
        legend.className = mergeClasses('mkt-radio-group__label', props.classNames?.label);
      });
      adoptElement<HTMLSpanElement>('span', (text) => {
        renderEffect(() => {
          const l = props.label;
          text.replaceChildren();
          if (l instanceof Node) text.appendChild(l);
          else if (l != null) text.textContent = String(l);
        });
      });
      adoptElement<HTMLSpanElement>('span', (req) => {
        req.className = 'mkt-radio-group__required';
        req.textContent = '*';
        req.setAttribute('aria-hidden', 'true');
        renderEffect(() => { req.hidden = !props.required; });
      });
      renderEffect(() => { legend.hidden = !props.label; });
    });

    adoptElement<HTMLParagraphElement>('p', (descEl) => {
      descEl.id = `${id}-description`;
      renderEffect(() => {
        descEl.className = mergeClasses('mkt-radio-group__description', props.classNames?.description);
      });
      renderEffect(() => {
        const d = props.description;
        descEl.replaceChildren();
        if (d instanceof Node) descEl.appendChild(d);
        else if (d != null) descEl.textContent = String(d);
        descEl.hidden = !d;
      });
    });

    adoptElement<HTMLDivElement>('div', (itemsWrap) => {
      renderEffect(() => {
        itemsWrap.className = mergeClasses('mkt-radio-group__items', props.classNames?.items);
      });
      if (!itemsWrap.firstChild) {
        for (const opt of props.options) {
          itemsWrap.appendChild(
            Radio({
              name: groupName,
              value: opt.value,
              label: opt.label,
              description: opt.description,
              get checked() { return selected() === opt.value; },
              get disabled() { return !!props.disabled || !!opt.disabled; },
              get size() { return props.size; },
              get color() { return props.color; },
              onChange: (e) => {
                if (e.currentTarget.checked) pick(opt.value);
              },
            }),
          );
        }
      }
    });

    adoptElement<HTMLParagraphElement>('p', (errEl) => {
      errEl.id = `${id}-error`;
      errEl.setAttribute('role', 'alert');
      renderEffect(() => {
        errEl.className = mergeClasses('mkt-radio-group__error', props.classNames?.error);
      });
      renderEffect(() => {
        const e = resolveError(props.error);
        const empty = e == null || e === false || e === '';
        errEl.replaceChildren();
        if (!empty) {
          if (e instanceof Node) errEl.appendChild(e);
          else errEl.textContent = String(e);
        }
        errEl.hidden = empty;
      });
    });

    assignRef(props.ref, root);
  });
}
