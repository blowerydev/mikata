import { getCurrentScope, onCleanup, renderEffect } from '@mikata/reactivity';
import { adoptElement, createRef } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { clampFloatingElement } from '../../utils/clamp-floating';
import { onClickOutside } from '../../utils/on-click-outside';
import { assignRef } from '../../utils/merge-refs';
import type { PopoverProps } from './Popover.types';
import { useProps } from '../../theme/component-defaults';
import './Popover.css';

export function Popover(userProps: PopoverProps): HTMLSpanElement {
  const props = useProps<PopoverProps>('Popover', userProps);

  const withArrow = props.withArrow;
  const closeOnClickOutside = props.closeOnClickOutside ?? true;
  const closeOnEscape = props.closeOnEscape ?? true;
  const onClose = props.onClose;

  return adoptElement<HTMLSpanElement>('span', (wrapper) => {
    renderEffect(() => {
      wrapper.className = mergeClasses('mkt-popover', props.class, props.classNames?.root);
    });
    wrapper.style.position = 'relative';
    wrapper.style.display = 'inline-block';

    const rawTarget = props.target;
    const target = typeof rawTarget === 'function' ? rawTarget() : rawTarget;
    if (target.parentNode !== wrapper) wrapper.appendChild(target);

    adoptElement<HTMLDivElement>('div', (dropdown) => {
      renderEffect(() => {
        dropdown.className = mergeClasses('mkt-popover__dropdown', props.classNames?.dropdown);
      });
      renderEffect(() => { dropdown.dataset.position = props.position ?? 'bottom'; });
      dropdown.setAttribute('role', 'dialog');
      renderEffect(() => {
        const isOpen = props.opened !== false;
        dropdown.hidden = !isOpen;
        if (isOpen) {
          const dispose = clampFloatingElement(dropdown);
          onCleanup(dispose);
        }
      });

      if (withArrow) {
        adoptElement<HTMLDivElement>('div', (arrow) => {
          renderEffect(() => {
            arrow.className = mergeClasses('mkt-popover__arrow', props.classNames?.arrow);
          });
        });
      }

      const children = props.children;
      if (children.parentNode !== dropdown) dropdown.appendChild(children);
    });

    if (closeOnClickOutside && onClose) {
      const wrapperRef = createRef<HTMLElement>();
      wrapperRef(wrapper);
      onClickOutside(wrapperRef, () => {
        if (props.opened !== false) onClose();
      });
    }

    if (closeOnEscape && onClose) {
      const handler = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && props.opened !== false) onClose();
      };
      document.addEventListener('keydown', handler);
      if (getCurrentScope()) {
        onCleanup(() => document.removeEventListener('keydown', handler));
      }
    }

    assignRef(props.ref, wrapper);
  });
}
