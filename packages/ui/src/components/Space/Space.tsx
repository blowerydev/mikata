import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { SpaceProps } from './Space.types';
import { useProps } from '../../theme/component-defaults';
import './Space.css';

const SPACE_MAP: Record<string, string> = {
  xs: 'var(--mkt-space-1)',
  sm: 'var(--mkt-space-2)',
  md: 'var(--mkt-space-4)',
  lg: 'var(--mkt-space-6)',
  xl: 'var(--mkt-space-8)',
};

function resolveDim(v: string | number | undefined): string {
  if (v == null) return '';
  if (typeof v === 'number') return `${v}px`;
  return SPACE_MAP[v] ?? v;
}

export function Space(userProps: SpaceProps = {}): HTMLElement {
  const props = useProps<SpaceProps>('Space', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-space', props.class);
    });
    el.setAttribute('aria-hidden', 'true');
    renderEffect(() => {
      const h = props.h;
      const w = props.w;
      if (h != null || w != null) {
        delete el.dataset.size;
        el.style.height = resolveDim(h);
        el.style.width = resolveDim(w);
        el.style.minWidth = resolveDim(w);
        el.style.flexShrink = w != null ? '0' : '';
      } else {
        el.dataset.size = props.size ?? 'md';
        el.style.height = '';
        el.style.width = '';
        el.style.minWidth = '';
        el.style.flexShrink = '';
      }
    });

    assignRef(props.ref, el);
  });
}
