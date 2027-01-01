import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { FlexProps } from './Flex.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './Flex.css';

const sizeMap: Record<string, string> = {
  xs: 'var(--mkt-space-1)',
  sm: 'var(--mkt-space-2)',
  md: 'var(--mkt-space-4)',
  lg: 'var(--mkt-space-6)',
  xl: 'var(--mkt-space-8)',
};

function resolveGap(value: string | undefined): string | undefined {
  if (value == null) return undefined;
  return sizeMap[value] ?? value;
}

export function Flex(userProps: FlexProps = {}): HTMLElement {
  const props = useProps<FlexProps>('Flex', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-flex', props.class, props.classNames?.root);
    });
    renderEffect(() => {
      if (props.inline) el.dataset.inline = '';
      else delete el.dataset.inline;
    });
    renderEffect(() => { el.style.flexDirection = props.direction ?? ''; });
    renderEffect(() => { el.style.flexWrap = props.wrap ?? ''; });
    renderEffect(() => { el.style.alignItems = props.align ?? ''; });
    renderEffect(() => { el.style.justifyContent = props.justify ?? ''; });
    renderEffect(() => {
      const rowGap = resolveGap(props.rowGap);
      const columnGap = resolveGap(props.columnGap);
      // `gap` is their shorthand: clearing either one after it would undo it.
      el.style.rowGap = '';
      el.style.columnGap = '';
      el.style.gap = resolveGap(props.gap) ?? '';
      if (rowGap) el.style.rowGap = rowGap;
      if (columnGap) el.style.columnGap = columnGap;
    });

    appendChildren(el, () => props.children);

    assignRef(props.ref, el);
  });
}
