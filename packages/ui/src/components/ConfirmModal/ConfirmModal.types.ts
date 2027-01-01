import type { MikataBaseProps, MikataContent } from '../../types';
import type { ModalParts, ModalSize } from '../Modal/Modal.types';

export type ConfirmModalIntent = 'default' | 'danger' | 'warning';
export type ConfirmModalParts = ModalParts | 'description' | 'icon' | 'actions';

export interface ConfirmModalProps extends MikataBaseProps {
  /** Dialog title shown in the header */
  title: string | Node;
  /** Supporting message describing the action and consequences */
  description?: string | Node;
  /** Optional extra body content rendered below description: text, nodes, or a mix */
  children?: MikataContent;
  /** Semantic severity controlling icon & confirm button color (default: 'default') */
  intent?: ConfirmModalIntent;
  /** Custom icon node shown beside the description */
  icon?: Node;
  /** Confirm button label (default: 'Confirm') */
  confirmLabel?: string;
  /** Cancel button label (default: 'Cancel') */
  cancelLabel?: string;
  /** External loading state on confirm button */
  loading?: boolean;
  /** Modal size preset (default: 'sm') */
  size?: ModalSize;
  /** Vertically center the modal (default: true) */
  centered?: boolean;
  /** Close on backdrop click (defaults to true for 'default', false for 'danger'/'warning') */
  closeOnClickOutside?: boolean;
  /** Close on Escape key (default: true) */
  closeOnEscape?: boolean;
  /** Called when the user confirms; may return a Promise to auto-show loading */
  onConfirm: () => void | Promise<void>;
  /** Called when the user cancels or dismisses the dialog */
  onCancel: () => void;
  classNames?: Partial<Record<ConfirmModalParts, string>>;
}

export type ConfirmDialogOptions = Omit<ConfirmModalProps, 'onConfirm' | 'onCancel'> & {
  onConfirm?: () => void | Promise<void>;
};
