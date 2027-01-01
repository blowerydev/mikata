import { getCurrentScope, onCleanup, renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { uniqueId } from '../../utils/unique-id';
import { assignRef } from '../../utils/merge-refs';
import type { SegmentedControlProps, SegmentedControlItem } from './SegmentedControl.types';
import { useProps } from '../../theme/component-defaults';
import './SegmentedControl.css';

function normalizeItem(item: string | SegmentedControlItem): SegmentedControlItem {
  return typeof item === 'string' ? { value: item, label: item } : item;
}

/**
 * Equal-width options with a sliding indicator. The indicator is placed in
 * CSS from `--mkt-sc-count` and `--mkt-sc-index`; nothing is measured in JS,
 * so its position does not depend on when the stylesheet loads.
 */
export function SegmentedControl(userProps: SegmentedControlProps): HTMLElement {
  const props = useProps<SegmentedControlProps>('SegmentedControl', userProps);

  const id = uniqueId('segmented');
  // `data` defines the button set and is read once - reactive item
  // lists need keyed reconcile, not supported here.
  const items = props.data.map(normalizeItem);
  let activeValue = props.value ?? props.defaultValue ?? items[0]?.value ?? '';
  const activeIndex = (): number => {
    const i = items.findIndex((it) => it.value === activeValue);
    return i < 0 ? 0 : i;
  };

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses(
        'mkt-segmented-control',
        props.fullWidth && 'mkt-segmented-control--full-width',
        props.class,
        props.classNames?.root,
      );
    });
    renderEffect(() => { root.dataset.size = props.size ?? 'sm'; });
    renderEffect(() => { root.dataset.color = props.color ?? 'primary'; });
    root.setAttribute('role', 'radiogroup');
    renderEffect(() => {
      const label = props.ariaLabel ?? props['aria-label'];
      if (label) root.setAttribute('aria-label', label);
      else root.removeAttribute('aria-label');
    });

    // Column count is structural - set once and forget. The active
    // index is updated by `syncActive` whenever a change occurs.
    root.style.setProperty('--mkt-sc-count', String(items.length));
    root.style.setProperty('--mkt-sc-index', String(activeIndex()));

    // Indicator slot. Width and position are entirely CSS-driven from
    // the two custom properties; this component only owns the class.
    adoptElement<HTMLDivElement>('div', (indicator) => {
      renderEffect(() => {
        indicator.className = mergeClasses(
          'mkt-segmented-control__indicator',
          props.classNames?.indicator,
        );
      });
    });

    const labels: HTMLLabelElement[] = [];
    const inputs: HTMLInputElement[] = [];

    function syncActive(): void {
      root.style.setProperty('--mkt-sc-index', String(activeIndex()));
      labels.forEach((label, i) => {
        const active = items[i].value === activeValue;
        if (active) label.dataset.active = '';
        else delete label.dataset.active;
        if (inputs[i]) inputs[i].checked = active;
      });
    }

    function commitActive(next: string): void {
      activeValue = next;
      props.onChange?.(activeValue);
      syncActive();
    }

    renderEffect(() => {
      if (props.value === undefined || props.value === activeValue) return;
      activeValue = props.value;
      syncActive();
    });

    items.forEach((item, index) => {
      const inputId = `${id}-${index}`;

      adoptElement<HTMLInputElement>('input', (input) => {
        input.setAttribute('type', 'radio');
        input.setAttribute('name', id);
        input.id = inputId;
        input.setAttribute('value', item.value);
        if (item.ariaLabel) input.setAttribute('aria-label', item.ariaLabel);
        input.className = mergeClasses('mkt-segmented-control__input', props.classNames?.input);
        // The server can't see browser-only sources such as localStorage, and a
        // radio that is checked already does not fire `change`.
        input.checked = item.value === activeValue;
        if (item.disabled) input.disabled = true;
        const onChange = () => {
          if (!item.disabled) commitActive(item.value);
        };
        input.addEventListener('change', onChange);
        if (getCurrentScope()) onCleanup(() => input.removeEventListener('change', onChange));
        inputs.push(input);
      });

      adoptElement<HTMLLabelElement>('label', (label) => {
        label.className = mergeClasses('mkt-segmented-control__label', props.classNames?.label);
        label.htmlFor = inputId;
        if (item.title) label.title = item.title;
        if (item.value === activeValue) label.dataset.active = '';
        else delete label.dataset.active;
        if (item.disabled) label.dataset.disabled = '';
        appendChildren(label, () => {
          const source = props.data[index];
          return typeof source === 'string' ? source : source?.label;
        });
        labels.push(label);
      });
    });

    assignRef(props.ref, root);
  });
}
