import { getCurrentScope, onCleanup, renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { assignRef } from '../../utils/merge-refs';
import { appendChildren } from '../../utils/append-children';
import type { CardProps, CardSectionProps } from './Card.types';
import './Card.css';

export function CardSection(userProps: CardSectionProps = {}): HTMLDivElement {
  const props = useProps<CardSectionProps>('CardSection', userProps);

  return adoptElement<HTMLDivElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses(
        'mkt-card__section',
        props.withBorder && 'mkt-card__section--bordered',
        props.inheritPadding && 'mkt-card__section--inherit-padding',
        props.class,
      );
    });
    const children = props.children;
    if (typeof children === 'string') {
      if (el.textContent !== children) el.textContent = children;
    } else if (children != null) {
      appendChildren(el, children);
    }
    assignRef(props.ref, el);
  });
}

export function Card(userProps: CardProps = {}): HTMLElement {
  const props = useProps<CardProps>('Card', userProps);

  const header = props.header;
  const footer = props.footer;

  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses(
        'mkt-card',
        props.withBorder && 'mkt-card--bordered',
        (props.interactive || props.onClick) && 'mkt-card--interactive',
        props.class,
        props.classNames?.root,
      );
    });
    renderEffect(() => { el.dataset.shadow = props.shadow ?? 'sm'; });
    renderEffect(() => { el.dataset.padding = props.padding ?? 'md'; });
    renderEffect(() => {
      if (props.radius !== undefined) el.dataset.radius = props.radius;
      else el.dataset.radius = 'sm';
    });

    if (props.onClick) {
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      const onClick = props.onClick;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(e as unknown as MouseEvent);
        }
      };
      el.addEventListener('click', onClick);
      el.addEventListener('keydown', onKeyDown);
      if (getCurrentScope()) {
        onCleanup(() => {
          el.removeEventListener('click', onClick);
          el.removeEventListener('keydown', onKeyDown);
        });
      }
    }

    if (header != null) {
      adoptElement<HTMLDivElement>('div', (headerEl) => {
        renderEffect(() => {
          headerEl.className = mergeClasses('mkt-card__header', props.classNames?.header);
        });
        if (typeof header === 'string') {
          if (headerEl.textContent !== header) headerEl.textContent = header;
        } else if (header.parentNode !== headerEl) {
          headerEl.appendChild(header);
        }
      });
    }

    adoptElement<HTMLDivElement>('div', (body) => {
      renderEffect(() => {
        body.className = mergeClasses('mkt-card__body', props.classNames?.body);
      });
      const children = props.children;
      if (Array.isArray(children) || children instanceof Node) {
        appendChildren(body, children);
      } else if (children != null && body.textContent !== String(children)) {
        body.textContent = String(children);
      }
    });

    if (footer != null) {
      adoptElement<HTMLDivElement>('div', (footerEl) => {
        renderEffect(() => {
          footerEl.className = mergeClasses('mkt-card__footer', props.classNames?.footer);
        });
        if (typeof footer === 'string') {
          if (footerEl.textContent !== footer) footerEl.textContent = footer;
        } else if (footer.parentNode !== footerEl) {
          footerEl.appendChild(footer);
        }
      });
    }

    assignRef(props.ref, el);
  });
}
