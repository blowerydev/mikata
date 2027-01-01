import { getCurrentScope, renderEffect } from '@mikata/reactivity';
import { _nodesOf, adoptElement, provide } from '@mikata/runtime';
import { uniqueId } from '../../utils/unique-id';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import { ChipGroupContext } from './chip-group-context';
import type { ChipGroupProps } from './ChipGroup.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';

const sizeMap: Record<string, string> = {
  xs: 'var(--mkt-space-1)',
  sm: 'var(--mkt-space-2)',
  md: 'var(--mkt-space-3)',
  lg: 'var(--mkt-space-4)',
  xl: 'var(--mkt-space-5)',
};

export function ChipGroup(userProps: ChipGroupProps = {}): HTMLElement {
  const props = useProps<ChipGroupProps>('ChipGroup', userProps);

  // `multiple`, `defaultValue`, `children`, `onChange` are structural - they
  // decide name/role, initial selection, and chip wiring at setup. `value`
  // also seeds the selection, and an effect below keeps it in sync.
  const multiple = props.multiple;
  const onChange = props.onChange;

  const name = uniqueId('chip-group');

  const resolved = props.value ?? props.defaultValue;
  const selected = new Set<string>(
    resolved == null ? [] : Array.isArray(resolved) ? resolved : [resolved],
  );
  const inputs: HTMLInputElement[] = [];

  const syncSelected = (value: string | string[] | null | undefined) => {
    selected.clear();
    if (value != null) {
      const values = Array.isArray(value) ? value : [value];
      for (const item of values) selected.add(item);
    }
    for (const input of inputs) input.checked = selected.has(input.value);
  };

  const applyToChipInput = (input: HTMLInputElement) => {
    if (inputs.includes(input)) return;
    input.type = multiple ? 'checkbox' : 'radio';
    if (!multiple) input.name = name;
    inputs.push(input);
    input.checked = input.value ? selected.has(input.value) : false;
    input.addEventListener('change', () => {
      if (multiple) {
        if (input.checked) selected.add(input.value);
        else selected.delete(input.value);
        onChange?.(Array.from(selected));
      } else {
        if (input.checked) {
          syncSelected(input.value);
          onChange?.(input.value);
        }
      }
    });
  };

  if (getCurrentScope()) {
    provide(ChipGroupContext, (input) => {
      applyToChipInput(input);
      return () => inputs.splice(inputs.indexOf(input), 1);
    });
  }

  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-chip-group', props.class);
    });
    el.setAttribute('role', multiple ? 'group' : 'radiogroup');
    el.style.display = 'flex';
    el.style.flexWrap = 'wrap';
    renderEffect(() => {
      if (props.value !== undefined) syncSelected(props.value);
    });
    renderEffect(() => {
      const gap = props.gap ?? 'sm';
      el.style.gap = sizeMap[gap] ?? gap;
    });

    // Chips that were created before the group, without JSX.
    const prepareChip = (child: Node) => {
      if (child instanceof HTMLElement) {
        const input = child.querySelector('input.mkt-chip__input') as HTMLInputElement | null;
        if (input) applyToChipInput(input);
      }
    };

    appendChildren(el, () => {
      const children = props.children;
      for (const child of _nodesOf(children)) prepareChip(child);
      return children;
    });

    assignRef(props.ref, el);
  });
}
