import { onCleanup } from '@mikata/runtime';
import { renderEffect } from '@mikata/reactivity';
import { mergeClasses } from '../../utils/class-merge';
import { applyThemeToPortal } from '../../utils/get-color-scheme';
import { createBodyPortal } from '../_internal/body-portal';
import { appendChildren } from '../../utils/append-children';
import { assignRef } from '../../utils/merge-refs';
import type { AffixProps } from './Affix.types';
import { useProps } from '../../theme/component-defaults';
import './Affix.css';

function resolveCss(v: number | string | undefined): string | undefined {
  if (v == null) return undefined;
  return typeof v === 'number' ? `${v}px` : v;
}

export function Affix(userProps: AffixProps = {}): Comment {
  const props = useProps<AffixProps>('Affix', userProps);
  return createBodyPortal('mkt-affix', () => mountAffix(props));
}

function mountAffix(props: AffixProps): void {
  const el = document.createElement('div');
  renderEffect(() => {
    el.className = mergeClasses('mkt-affix', props.class);
  });
  applyThemeToPortal(el);

  renderEffect(() => {
    const position = props.position ?? { bottom: 20, right: 20 };
    el.style.top = resolveCss(position.top) ?? '';
    el.style.right = resolveCss(position.right) ?? '';
    el.style.bottom = resolveCss(position.bottom) ?? '';
    el.style.left = resolveCss(position.left) ?? '';
  });
  renderEffect(() => {
    const z = props.zIndex;
    if (z != null) el.style.zIndex = String(z);
    else el.style.removeProperty('z-index');
  });

  // `children` content is structural — set once at setup.
  appendChildren(el, () => props.children);

  document.body.appendChild(el);

  assignRef(props.ref, el);

  onCleanup(() => { el.remove(); });
}
