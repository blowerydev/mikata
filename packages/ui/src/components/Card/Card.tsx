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
    appendChildren(el, () => props.children);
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
        } else {
          appendChildren(headerEl, header);
        }
      });
    }

    adoptElement<HTMLDivElement>('div', (body) => {
      renderEffect(() => {
        body.className = mergeClasses('mkt-card__body', props.classNames?.body);
      });
      appendChildren(body, () => props.children);
    });

    if (footer != null) {
      adoptElement<HTMLDivElement>('div', (footerEl) => {
        renderEffect(() => {
          footerEl.className = mergeClasses('mkt-card__footer', props.classNames?.footer);
        });
        if (typeof footer === 'string') {
          if (footerEl.textContent !== footer) footerEl.textContent = footer;
        } else {
          appendChildren(footerEl, footer);
        }
      });
    }

    assignRef(props.ref, el);
  });
}
