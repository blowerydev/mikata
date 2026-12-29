import { effect, renderEffect, signal } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { uniqueId } from '../../utils/unique-id';
import { assignRef } from '../../utils/merge-refs';
import { useProps } from '../../theme/component-defaults';
import { Checkbox } from '../Checkbox';
import { hasError, resolveError } from '../_internal/field-aria';
import type { CheckboxGroupProps } from './CheckboxGroup.types';
import './CheckboxGroup.css';

export function CheckboxGroup(userProps: CheckboxGroupProps): HTMLFieldSetElement {
  const props = useProps<CheckboxGroupProps>('CheckboxGroup', userProps);
  const id = uniqueId('checkbox-group');
  const [selected, setSelected] = signal<string[]>(props.value ?? props.defaultValue ?? []);

  effect(() => {
    if (props.value !== undefined) setSelected(props.value);
  });

  const toggleValue = (val: string, checked: boolean) => {
    const cur = selected();
    const next = checked
      ? (cur.includes(val) ? cur : [...cur, val])
      : cur.filter((v) => v !== val);
    if (props.value === undefined) setSelected(next);
    props.onChange?.(next);
  };

  return adoptElement<HTMLFieldSetElement>('fieldset', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-checkbox-group', props.class, props.classNames?.root);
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
        legend.className = mergeClasses('mkt-checkbox-group__label', props.classNames?.label);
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
        req.className = 'mkt-checkbox-group__required';
        req.textContent = '*';
        req.setAttribute('aria-hidden', 'true');
        renderEffect(() => { req.hidden = !props.required; });
      });
      renderEffect(() => { legend.hidden = !props.label; });
    });

    adoptElement<HTMLParagraphElement>('p', (descEl) => {
      descEl.id = `${id}-description`;
      renderEffect(() => {
        descEl.className = mergeClasses('mkt-checkbox-group__description', props.classNames?.description);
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
        itemsWrap.className = mergeClasses('mkt-checkbox-group__items', props.classNames?.items);
      });
      if (!itemsWrap.firstChild) {
        for (const opt of props.options) {
          itemsWrap.appendChild(
            Checkbox({
              label: opt.label,
              description: opt.description,
              get checked() { return selected().includes(opt.value); },
              get disabled() { return !!props.disabled || !!opt.disabled; },
              get size() { return props.size; },
              get color() { return props.color; },
              onChange: (e) => toggleValue(opt.value, e.currentTarget.checked),
            }),
          );
        }
      }
    });

    adoptElement<HTMLParagraphElement>('p', (errEl) => {
      errEl.id = `${id}-error`;
      errEl.setAttribute('role', 'alert');
      renderEffect(() => {
        errEl.className = mergeClasses('mkt-checkbox-group__error', props.classNames?.error);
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
