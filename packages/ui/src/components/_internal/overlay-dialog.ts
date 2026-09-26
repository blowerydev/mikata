import { createIcon, Close } from '../../internal/icons';
import { renderEffect } from '@mikata/reactivity';
import { createRef, isSSR, onCleanup } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { onFocusTrap } from '../../utils/on-focus-trap';
import { onScrollLock } from '../../utils/on-scroll-lock';
import { useUILabels } from '../../utils/use-i18n-optional';
import { uniqueId } from '../../utils/unique-id';
import { applyThemeToPortal } from '../../utils/get-color-scheme';
import { assignRef } from '../../utils/merge-refs';
import type { MikataBaseProps } from '../../types';

export type OverlayDialogParts =
  | 'root' | 'overlay' | 'content' | 'header' | 'title' | 'body' | 'close';

/** Props shared by Modal and Drawer. */
export interface OverlayDialogProps extends MikataBaseProps {
  title?: string | Node;
  closeOnClickOutside?: boolean;
  closeOnEscape?: boolean;
  onClose: () => void;
  withCloseButton?: boolean;
  classNames?: Partial<Record<OverlayDialogParts, string>>;
  children: Node;
}

export interface OverlayDialogOptions {
  /** BEM block class, e.g. `mkt-modal`; also names the placeholder comment. */
  block: string;
  props: OverlayDialogProps;
  /** Nest the panel inside the overlay (Modal) or beside it (Drawer). */
  contentInOverlay: boolean;
  /** Apply the variant's size / position styling to the panel. */
  setupContent: (content: HTMLElement) => void;
}

/**
 * Build a portaled dialog: overlay + panel (header with title and close
 * button, then body) appended to `document.body`, with focus trap, scroll
 * lock and Escape / outside-click closing. Returns the Comment that holds
 * the component's slot in its parent.
 *
 * Only the Comment lives in the component's logical slot in the SSR tree,
 * which hydrates via the adoption cursor automatically (Comment nodes are
 * nodeType 8 and adoptNext handles them). Nothing to route through
 * `adoptElement` since there's no SSR-emitted portal content to adopt.
 */
export function createOverlayDialog(options: OverlayDialogOptions): Comment {
  const { block, props } = options;

  // `title`, `children`, `withCloseButton`, `closeOnClickOutside`,
  // `closeOnEscape` are structural — they decide which DOM nodes and
  // listeners exist.
  const title = props.title;
  const children = props.children;
  const withCloseButton = props.withCloseButton ?? true;
  const closeOnClickOutside = props.closeOnClickOutside ?? true;
  const closeOnEscape = props.closeOnEscape ?? true;
  const onClose = props.onClose;

  const contentRef = createRef<HTMLElement>();
  const id = uniqueId(block.replace(/^mkt-/, ''));
  const labels = useUILabels();

  if (isSSR() || !document.body) {
    return document.createComment(block);
  }

  const overlay = document.createElement('div');
  renderEffect(() => {
    overlay.className = mergeClasses(`${block}__overlay`, props.classNames?.overlay);
  });
  if (closeOnClickOutside) {
    overlay.addEventListener('click', onClose);
  }

  const content = document.createElement('div');
  renderEffect(() => {
    content.className = mergeClasses(`${block}__content`, props.classNames?.content);
  });
  content.setAttribute('role', 'dialog');
  content.setAttribute('aria-modal', 'true');
  if (title) content.setAttribute('aria-labelledby', `${id}-title`);
  options.setupContent(content);
  // Clicks inside the panel must not reach the overlay's close handler.
  if (options.contentInOverlay) content.addEventListener('click', (e) => e.stopPropagation());
  contentRef(content);

  if (title || withCloseButton) {
    const header = document.createElement('div');
    renderEffect(() => {
      header.className = mergeClasses(`${block}__header`, props.classNames?.header);
    });

    if (title) {
      const titleEl = document.createElement('h2');
      renderEffect(() => {
        titleEl.className = mergeClasses(`${block}__title`, props.classNames?.title);
      });
      titleEl.id = `${id}-title`;
      renderEffect(() => {
        const t = props.title;
        if (t == null) titleEl.replaceChildren();
        else if (t instanceof Node) titleEl.replaceChildren(t);
        else titleEl.textContent = t;
      });
      header.appendChild(titleEl);
    }

    if (withCloseButton) {
      const closeBtn = document.createElement('button');
      renderEffect(() => {
        closeBtn.className = mergeClasses(`${block}__close`, props.classNames?.close);
      });
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', labels.close);
      closeBtn.appendChild(createIcon(Close, { strokeWidth: 1.5 }));
      closeBtn.addEventListener('click', onClose);
      header.appendChild(closeBtn);
    }

    content.appendChild(header);
  }

  const body = document.createElement('div');
  renderEffect(() => {
    body.className = mergeClasses(`${block}__body`, props.classNames?.body);
  });
  body.appendChild(children);
  content.appendChild(body);

  const root = document.createElement('div');
  renderEffect(() => {
    root.className = mergeClasses(block, props.class, props.classNames?.root);
  });
  applyThemeToPortal(root);
  root.appendChild(overlay);
  if (options.contentInOverlay) overlay.appendChild(content);
  else root.appendChild(content);
  document.body.appendChild(root);

  onFocusTrap(contentRef);
  onScrollLock();

  if (closeOnEscape) {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    onCleanup(() => document.removeEventListener('keydown', handler));
  }

  onCleanup(() => {
    root.remove();
  });

  assignRef(props.ref, content);

  return document.createComment(block);
}
