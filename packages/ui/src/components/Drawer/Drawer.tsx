import { createOverlayDialog } from '../_internal/overlay-dialog';
import type { DrawerProps } from './Drawer.types';
import { useProps } from '../../theme/component-defaults';
import './Drawer.css';

export function Drawer(userProps: DrawerProps): Comment {
  const props = useProps<DrawerProps>('Drawer', userProps);

  // `position` and `size` are structural: the panel's edge and extent are
  // set once.
  const position = props.position ?? 'right';
  const size = props.size ?? '320px';

  return createOverlayDialog({
    block: 'mkt-drawer',
    props,
    contentInOverlay: false,
    setupContent(content) {
      content.dataset.position = position;
      const isHorizontal =
        position === 'left' || position === 'right' || position === 'start' || position === 'end';
      if (isHorizontal) content.style.width = size;
      else content.style.height = size;
    },
  });
}
