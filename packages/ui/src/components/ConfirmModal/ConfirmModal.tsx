import { createScope, signal } from '@mikata/reactivity';
import { isSSR } from '@mikata/runtime';
import { createBodyPortal } from '../_internal/body-portal';
import { appendChildren } from '../../utils/append-children';
import { createOverlayDialog } from '../_internal/overlay-dialog';
import { Button } from '../Button';
import { useProps } from '../../theme/component-defaults';
import { mergeClasses } from '../../utils/class-merge';
import { uniqueId } from '../../utils/unique-id';
import type { ConfirmDialogOptions, ConfirmModalIntent, ConfirmModalProps } from './ConfirmModal.types';
import '../Modal/Modal.css';
import './ConfirmModal.css';

function createAlertIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of [
    ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' }],
    ['path', { d: 'M12 9v4' }],
    ['path', { d: 'M12 17h.01' }],
  ] as const) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  }
  return svg;
}

const INTENT_COLOR: Record<ConfirmModalIntent, 'primary' | 'red' | 'yellow'> = {
  default: 'primary',
  danger: 'red',
  warning: 'yellow',
};

export function ConfirmModal(userProps: ConfirmModalProps): Comment {
  const props = useProps<ConfirmModalProps>('ConfirmModal', userProps);
  return createBodyPortal('mkt-confirm-modal', () => mountConfirmModal(props));
}

function mountConfirmModal(props: ConfirmModalProps): void {
  const intent: ConfirmModalIntent = props.intent ?? 'default';
  const descId = props.description ? uniqueId('confirm-desc') : undefined;
  const [busy, setBusy] = signal(false);

  const layout = document.createElement('div');
  layout.className = 'mkt-confirm-modal__layout';
  layout.dataset.intent = intent;

  if (props.icon || intent !== 'default') {
    const iconWrap = document.createElement('div');
    iconWrap.className = mergeClasses('mkt-confirm-modal__icon', props.classNames?.icon);
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.appendChild(props.icon ?? createAlertIcon());
    layout.appendChild(iconWrap);
  }

  const copy = document.createElement('div');
  copy.className = 'mkt-confirm-modal__copy';

  if (props.description) {
    const descEl = document.createElement('p');
    descEl.id = descId!;
    descEl.className = mergeClasses('mkt-confirm-modal__description', props.classNames?.description);
    if (props.description instanceof Node) descEl.appendChild(props.description);
    else descEl.textContent = props.description;
    copy.appendChild(descEl);
  }

  appendChildren(copy, () => props.children);
  layout.appendChild(copy);

  const actions = document.createElement('div');
  actions.className = mergeClasses('mkt-confirm-modal__actions', props.classNames?.actions);

  const cancelBtn = Button({
    variant: 'outline',
    color: 'gray',
    get disabled() { return !!props.loading || busy(); },
    children: props.cancelLabel ?? 'Cancel',
    onClick: () => props.onCancel(),
  });
  // Safe initial focus on Cancel so accidental Enter/Space won't trigger destructive action.
  cancelBtn.setAttribute('autofocus', '');

  const confirmBtn = Button({
    variant: 'filled',
    color: INTENT_COLOR[intent],
    get loading() { return !!props.loading || busy(); },
    children: props.confirmLabel ?? 'Confirm',
    onClick: () => {
      if (busy() || props.loading) return;
      const result = props.onConfirm();
      if (result && typeof (result as Promise<void>).then === 'function') {
        setBusy(true);
        (result as Promise<void>).finally(() => setBusy(false));
      }
    },
  });

  actions.appendChild(cancelBtn);
  actions.appendChild(confirmBtn);

  createOverlayDialog({
    block: 'mkt-modal',
    props: {
      title: props.title,
      children: layout,
      footer: actions,
      role: 'alertdialog',
      ariaDescribedBy: descId,
      withCloseButton: false,
      closeOnClickOutside: props.closeOnClickOutside ?? intent === 'default',
      closeOnEscape: props.closeOnEscape ?? true,
      onClose: () => {
        if (!busy() && !props.loading) props.onCancel();
      },
      class: props.class,
      classNames: props.classNames,
      ref: props.ref,
    },
    contentInOverlay: true,
    setupContent(content) {
      content.dataset.size = props.size ?? 'sm';
      if (props.centered ?? true) content.dataset.centered = '';
    },
  });
}

/**
 * Imperatively open a `ConfirmModal` and resolve to `true` (confirmed) or `false` (cancelled).
 */
export function confirmDialog(options: ConfirmDialogOptions): Promise<boolean> {
  if (isSSR() || !document.body) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const scope = createScope(() => {
      const finish = (accepted: boolean) => {
        if (settled) return;
        settled = true;
        scope.dispose();
        resolve(accepted);
      };

      ConfirmModal({
        ...options,
        onConfirm: async () => {
          await options.onConfirm?.();
          finish(true);
        },
        onCancel: () => finish(false),
      });
    });
  });
}
