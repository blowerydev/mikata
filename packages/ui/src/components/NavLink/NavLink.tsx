import { createIcon, ChevronRight } from '../../internal/icons';
import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { assignRef } from '../../utils/merge-refs';
import type { NavLinkProps } from './NavLink.types';
import { appendChildren, readContent } from '../../utils/append-children';
import './NavLink.css';

export function NavLink(userProps: NavLinkProps): HTMLElement {
  const props = useProps<NavLinkProps>('NavLink', userProps);

  // Structural props read once: href picks tag, icon/description slot
  // presence, and whether children turn this into a disclosure.
  const href = props.href;
  const icon = props.icon;
  const description = props.description;
  // Read before the element they go into exists, so they can't be adopted.
  const children = readContent(() => props.children);
  const hasChildren = children != null && !(Array.isArray(children) && children.length === 0);
  let isOpen = props.opened ?? props.defaultOpened ?? false;

  let chevronRef: HTMLSpanElement | null = null;
  let controlRef: HTMLElement | null = null;
  let childContainerEl: HTMLDivElement | null = null;

  const setOpenState = (next: boolean) => {
    isOpen = next;
    if (controlRef) controlRef.setAttribute('aria-expanded', String(isOpen));
    if (chevronRef) {
      if (isOpen) chevronRef.dataset.rotated = '';
      else delete chevronRef.dataset.rotated;
    }
    if (childContainerEl) childContainerEl.hidden = !isOpen;
  };

  const buildControl = () =>
    adoptElement<HTMLElement>(href ? 'a' : 'button', (control) => {
      controlRef = control;
      renderEffect(() => {
        control.className = mergeClasses(
          'mkt-navlink',
          props.active && 'mkt-navlink--active',
          props.disabled && 'mkt-navlink--disabled',
          props.class,
          props.classNames?.root,
        );
      });
      renderEffect(() => { control.dataset.variant = props.variant ?? 'light'; });
      renderEffect(() => { control.dataset.color = props.color ?? 'primary'; });

      if (href) {
        control.setAttribute('href', href);
      } else {
        control.setAttribute('type', 'button');
      }

      renderEffect(() => {
        const disabled = !!props.disabled;
        if (!href) (control as HTMLButtonElement).disabled = disabled;
        if (disabled) control.setAttribute('aria-disabled', 'true');
        else control.removeAttribute('aria-disabled');
      });

      if (icon) {
        adoptElement<HTMLSpanElement>('span', (iconWrap) => {
          renderEffect(() => {
            iconWrap.className = mergeClasses('mkt-navlink__icon', props.classNames?.icon);
          });
          appendChildren(iconWrap, icon);
        });
      }

      adoptElement<HTMLDivElement>('div', (textWrap) => {
        textWrap.className = 'mkt-navlink__body';

        adoptElement<HTMLSpanElement>('span', (labelEl) => {
          renderEffect(() => {
            labelEl.className = mergeClasses('mkt-navlink__label', props.classNames?.label);
          });
          renderEffect(() => {
            const l = props.label;
            labelEl.replaceChildren();
            if (l instanceof Node) labelEl.appendChild(l);
            else if (l != null) labelEl.textContent = String(l);
          });
        });

        if (description) {
          adoptElement<HTMLSpanElement>('span', (descEl) => {
            renderEffect(() => {
              descEl.className = mergeClasses('mkt-navlink__description', props.classNames?.description);
            });
            renderEffect(() => {
              const d = props.description;
              if (d == null) descEl.replaceChildren();
              else if (d instanceof Node) descEl.replaceChildren(d);
              else descEl.textContent = d;
            });
          });
        }
      });

      if (hasChildren) {
        adoptElement<HTMLSpanElement>('span', (chevron) => {
          chevronRef = chevron;
          renderEffect(() => {
            chevron.className = mergeClasses('mkt-navlink__chevron', props.classNames?.chevron);
          });
          if (!chevron.firstChild) {
            chevron.appendChild(createIcon(ChevronRight, { size: 14, strokeWidth: 1.5 }));
          }
          if (isOpen) chevron.dataset.rotated = '';
        });
        control.setAttribute('aria-expanded', String(isOpen));
        renderEffect(() => {
          if (props.opened !== undefined) setOpenState(!!props.opened);
        });
      }

      assignRef(props.ref, control);
    });

  if (!hasChildren) {
    const controlLink = buildControl();
    controlLink.addEventListener('click', (e) => {
      if (props.disabled) {
        e.preventDefault();
        return;
      }
      props.onClick?.(e as MouseEvent);
    });
    return controlLink;
  }

  return adoptElement<HTMLDivElement>('div', (wrapper) => {
    wrapper.className = 'mkt-navlink-wrapper';

    const controlLink = buildControl();

    adoptElement<HTMLDivElement>('div', (childContainer) => {
      childContainerEl = childContainer;
      renderEffect(() => {
        childContainer.className = mergeClasses('mkt-navlink__children', props.classNames?.children);
      });
      childContainer.hidden = !isOpen;
      appendChildren(childContainer, children);
    });

    controlLink.addEventListener('click', (e) => {
      if (props.disabled) return;
      if (props.opened === undefined) setOpenState(!isOpen);
      props.onClick?.(e as MouseEvent);
    });
  });
}
