import { getCurrentScope, onCleanup, renderEffect, runWithOwner } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { clampFloatingElement } from '../../utils/clamp-floating';
import { assignRef } from '../../utils/merge-refs';
import type { HoverCardProps } from './HoverCard.types';
import { useProps } from '../../theme/component-defaults';
import './HoverCard.css';

export function HoverCard(userProps: HoverCardProps): HTMLElement {
  const props = useProps<HoverCardProps>('HoverCard', userProps);

  const withArrow = props.withArrow;
  const openDelay = props.openDelay ?? 150;
  const closeDelay = props.closeDelay ?? 150;

  return adoptElement<HTMLElement>('span', (wrapper) => {
    renderEffect(() => {
      wrapper.className = mergeClasses('mkt-hover-card', props.class, props.classNames?.root);
    });

    const rawTarget = props.target;
    const target = typeof rawTarget === 'function' ? rawTarget() : rawTarget;
    appendChildren(wrapper, target);

    // The dropdown is NOT in the SSR tree (it only appears on hover
    // after mount). Built lazily on first show so `props.children` is
    // evaluated outside hydration, then reused across show/hide cycles.
    let dropdown: HTMLDivElement | null = null;
    const scope = getCurrentScope();
    const ensureDropdown = (): HTMLDivElement => {
      if (dropdown) return dropdown;
      dropdown = document.createElement('div');
      dropdown.className = mergeClasses('mkt-hover-card__dropdown', props.classNames?.dropdown);
      dropdown.dataset.position = props.position ?? 'bottom';
      dropdown.setAttribute('role', 'dialog');
      if (withArrow) {
        const arrow = document.createElement('div');
        arrow.className = mergeClasses('mkt-hover-card__arrow', props.classNames?.arrow);
        dropdown.appendChild(arrow);
      }
      appendChildren(dropdown, () => props.children);
      return dropdown;
    };

    let openT: ReturnType<typeof setTimeout> | undefined;
    let closeT: ReturnType<typeof setTimeout> | undefined;
    let disposeClamp: (() => void) | undefined;
    let visible = false;

    const show = () => {
      clearTimeout(closeT);
      if (visible) return;
      openT = setTimeout(() => {
        const dd = runWithOwner(scope, ensureDropdown);
        wrapper.appendChild(dd);
        disposeClamp?.();
        disposeClamp = clampFloatingElement(dd);
        visible = true;
      }, openDelay);
    };

    const hide = () => {
      clearTimeout(openT);
      if (!visible) return;
      closeT = setTimeout(() => {
        disposeClamp?.();
        disposeClamp = undefined;
        dropdown?.parentNode?.removeChild(dropdown);
        visible = false;
      }, closeDelay);
    };

    wrapper.addEventListener('mouseenter', show);
    wrapper.addEventListener('mouseleave', hide);
    wrapper.addEventListener('focusin', show);
    wrapper.addEventListener('focusout', hide);

    if (getCurrentScope()) {
      onCleanup(() => {
        clearTimeout(openT);
        clearTimeout(closeT);
        disposeClamp?.();
        dropdown?.parentNode?.removeChild(dropdown);
        wrapper.removeEventListener('mouseenter', show);
        wrapper.removeEventListener('mouseleave', hide);
        wrapper.removeEventListener('focusin', show);
        wrapper.removeEventListener('focusout', hide);
      });
    }

    assignRef(props.ref, wrapper);
  });
}
