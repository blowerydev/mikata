import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import type { MikataContent } from '../../types';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { HighlightProps } from './Highlight.types';
import { useProps } from '../../theme/component-defaults';

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function Highlight(userProps: HighlightProps): HTMLSpanElement {
  const props = useProps<HighlightProps>('Highlight', userProps);

  const render = (): MikataContent => {
    const terms = [props.highlight].flat().filter((term) => term && term.length > 0);
    if (terms.length === 0) return props.children;
    const marked = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
    // Splitting by a group puts what matched at the odd positions.
    return props.children.split(marked).map((part, i) => {
      if (i % 2 === 0) return part;
      return adoptElement<HTMLElement>('mark', (mark) => {
        mark.className = 'mkt-mark';
        mark.dataset.color = props.color ?? 'yellow';
        mark.textContent = part;
      });
    });
  };

  return adoptElement<HTMLSpanElement>('span', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-highlight', props.class);
    });
    appendChildren(el, render);
    assignRef(props.ref, el);
  });
}
