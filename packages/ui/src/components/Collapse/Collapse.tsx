import { effect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { CollapseProps } from './Collapse.types';
import { useProps } from '../../theme/component-defaults';
import './Collapse.css';

export function Collapse(userProps: CollapseProps): HTMLElement {
  const props = useProps<CollapseProps>('Collapse', userProps);

  const children = props.children;
  const duration = props.duration ?? 200;
  const timing = props.timing;
  const onTransitionEnd = props.onTransitionEnd;

  return adoptElement<HTMLElement>('div', (root) => {
    root.className = mergeClasses('mkt-collapse', props.class);
    root.style.setProperty('--_collapse-duration', `${duration}ms`);
    if (timing) root.style.transitionTimingFunction = timing;
    root.style.overflow = 'hidden';
    root.style.transitionProperty = 'height';
    root.style.transitionDuration = `${duration}ms`;

    let innerEl: HTMLDivElement | null = null;
    adoptElement<HTMLDivElement>('div', (inner) => {
      innerEl = inner;
      if (children && children.parentNode !== inner) inner.appendChild(children);
    });

    const readOpen = (): boolean => {
      const v = props.in;
      return typeof v === 'function' ? (v as () => boolean)() : Boolean(v);
    };

    const initialOpen = readOpen();
    root.style.height = initialOpen ? 'auto' : '0px';
    root.setAttribute('aria-hidden', initialOpen ? 'false' : 'true');

    let first = true;
    effect(() => {
      const o = readOpen();
      if (first) {
        first = false;
        return;
      }
      animate(o);
    });

    function animate(o: boolean) {
      root.setAttribute('aria-hidden', o ? 'false' : 'true');
      const h = innerEl?.offsetHeight ?? 0;
      if (o) {
        root.style.height = `${h}px`;
        const handle = () => {
          root.style.height = 'auto';
          root.removeEventListener('transitionend', handle);
          onTransitionEnd?.();
        };
        requestAnimationFrame(() => {
          root.style.height = '0px';
          requestAnimationFrame(() => {
            root.style.height = `${h}px`;
            root.addEventListener('transitionend', handle);
          });
        });
      } else {
        root.style.height = `${h}px`;
        requestAnimationFrame(() => {
          root.style.height = '0px';
          const handle = () => {
            root.removeEventListener('transitionend', handle);
            onTransitionEnd?.();
          };
          root.addEventListener('transitionend', handle);
        });
      }
    }

    assignRef(props.ref, root);
  });
}
