import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { GroupProps } from './Group.types';
import { useProps } from '../../theme/component-defaults';
import './Group.css';

export function Group(userProps: GroupProps = {}): HTMLElement {
  const props = useProps<GroupProps>('Group', userProps);
  return adoptElement<HTMLElement>('div', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-group', props.classNames?.root, props.class);
    });

    renderEffect(() => {
      if (props.gap) el.dataset.gap = props.gap;
      else delete el.dataset.gap;
    });
    renderEffect(() => {
      if (props.wrap) el.dataset.wrap = '';
      else delete el.dataset.wrap;
    });
    renderEffect(() => {
      if (props.grow) el.dataset.grow = '';
      else delete el.dataset.grow;
    });
    renderEffect(() => { el.style.alignItems = props.align ?? ''; });
    renderEffect(() => { el.style.justifyContent = props.justify ?? ''; });

    const children = props.children;
    if (children) {
      if (Array.isArray(children)) {
        for (const c of children) if (c.parentNode !== el) el.appendChild(c);
      } else if (children.parentNode !== el) {
        el.appendChild(children);
      }
    }

    assignRef(props.ref, el);
  });
}
