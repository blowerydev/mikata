import { renderEffect } from '@mikata/reactivity';
import { createOverlayDialog } from '../_internal/overlay-dialog';
import type { ModalProps } from './Modal.types';
import { useProps } from '../../theme/component-defaults';
import './Modal.css';

export function Modal(userProps: ModalProps): Comment {
  const props = useProps<ModalProps>('Modal', userProps);

  return createOverlayDialog({
    block: 'mkt-modal',
    props,
    contentInOverlay: true,
    setupContent(content) {
      renderEffect(() => { content.dataset.size = props.size ?? 'md'; });
      renderEffect(() => {
        if (props.centered) content.dataset.centered = '';
        else delete content.dataset.centered;
      });
    },
  });
}
