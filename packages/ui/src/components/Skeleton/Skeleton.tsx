import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { SkeletonProps } from './Skeleton.types';
import { useProps } from '../../theme/component-defaults';
import './Skeleton.css';

export function Skeleton(userProps: SkeletonProps = {}): HTMLElement {
  const props = useProps<SkeletonProps>('Skeleton', userProps);

  // `visible`, `children`, `circle` are structural - they decide
  // whether the skeleton or the children are shown, and whether the
  // shape is circular.
  const visible = props.visible ?? true;
  const circle = props.circle;

  // Components attach themselves to the element around them as soon as they are
  // created, so do not read children that are not shown.
  const children = visible ? undefined : props.children;
  if (children) {
    assignRef(props.ref, children as HTMLElement);
    return children as HTMLElement;
  }

  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-skeleton', props.class);
    });

    if (circle) {
      renderEffect(() => {
        const size = props.width || props.height || '40px';
        el.style.width = size;
        el.style.height = size;
      });
      el.dataset.radius = 'full';
    } else {
      renderEffect(() => {
        if (props.height) el.style.height = props.height;
        else el.style.height = '';
      });
      renderEffect(() => {
        if (props.width) el.style.width = props.width;
        else el.style.width = '';
      });
      renderEffect(() => { el.dataset.radius = props.radius ?? 'md'; });
    }

    assignRef(props.ref, el);
  });
}
