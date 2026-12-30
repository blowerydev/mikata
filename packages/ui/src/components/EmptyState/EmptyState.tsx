import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { assignRef } from '../../utils/merge-refs';
import type { EmptyStateProps } from './EmptyState.types';
import './EmptyState.css';

export function EmptyState(userProps: EmptyStateProps = {}): HTMLElement {
  const props = useProps<EmptyStateProps>('EmptyState', userProps);

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-empty-state', props.class, props.classNames?.root);
    });
    renderEffect(() => { root.dataset.size = props.size ?? 'md'; });
    renderEffect(() => { root.dataset.variant = props.variant ?? 'default'; });

    adoptElement<HTMLDivElement>('div', (iconWrap) => {
      renderEffect(() => {
        iconWrap.className = mergeClasses('mkt-empty-state__icon', props.classNames?.icon);
      });
      iconWrap.setAttribute('aria-hidden', 'true');
      renderEffect(() => {
        const icon = props.icon;
        iconWrap.replaceChildren();
        if (icon) iconWrap.appendChild(icon);
        iconWrap.hidden = !icon;
      });
    });

    adoptElement<HTMLHeadingElement>('h3', (titleEl) => {
      renderEffect(() => {
        titleEl.className = mergeClasses('mkt-empty-state__title', props.classNames?.title);
      });
      renderEffect(() => {
        const title = props.title;
        titleEl.replaceChildren();
        if (title instanceof Node) titleEl.appendChild(title);
        else if (title != null) titleEl.textContent = String(title);
        titleEl.hidden = !title;
      });
    });

    adoptElement<HTMLParagraphElement>('p', (descEl) => {
      renderEffect(() => {
        descEl.className = mergeClasses('mkt-empty-state__description', props.classNames?.description);
      });
      renderEffect(() => {
        const desc = props.description;
        descEl.replaceChildren();
        if (desc instanceof Node) descEl.appendChild(desc);
        else if (desc != null) descEl.textContent = String(desc);
        descEl.hidden = !desc;
      });
    });

    adoptElement<HTMLDivElement>('div', (actionWrap) => {
      renderEffect(() => {
        actionWrap.className = mergeClasses('mkt-empty-state__action', props.classNames?.action);
      });
      renderEffect(() => {
        const raw = props.action;
        const action = typeof raw === 'function' ? raw() : raw;
        actionWrap.replaceChildren();
        if (action) actionWrap.appendChild(action);
        actionWrap.hidden = !action;
      });
    });

    assignRef(props.ref, root);
  });
}
