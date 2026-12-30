import { effect, getCurrentScope, onCleanup } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { CollapseProps } from './Collapse.types';
import { useProps } from '../../theme/component-defaults';
import './Collapse.css';

export function Collapse(userProps: CollapseProps): HTMLElement {
  const props = useProps<CollapseProps>('Collapse', userProps);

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
      const children = props.children;
      if (children && children.parentNode !== inner) inner.appendChild(children);
    });

    const readOpen = (): boolean => {
      const v = props.in;
      return typeof v === 'function' ? (v as () => boolean)() : Boolean(v);
    };

    const syncA11y = (open: boolean) => {
      root.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (open) root.removeAttribute('inert');
      else root.setAttribute('inert', '');
    };

    const isInstant = (): boolean => {
      if (duration <= 0) return true;
      if (typeof window === 'undefined') return true;
      if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
      }
      if (typeof getComputedStyle === 'function') {
        const computed = getComputedStyle(root).transitionDuration;
        if (computed === '0s' || computed === '0ms') return true;
      }
      return false;
    };

    const initialOpen = readOpen();
    root.style.height = initialOpen ? 'auto' : '0px';
    syncA11y(initialOpen);

    let raf1 = 0;
    let raf2 = 0;
    let activeHandler: (() => void) | null = null;

    const cancelPending = () => {
      if (raf1 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf1);
      if (raf2 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf2);
      raf1 = 0;
      raf2 = 0;
      if (activeHandler) {
        root.removeEventListener('transitionend', activeHandler);
        activeHandler = null;
      }
    };

    if (getCurrentScope()) {
      onCleanup(cancelPending);
    }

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
      cancelPending();
      syncA11y(o);

      if (isInstant() || typeof requestAnimationFrame !== 'function') {
        root.style.height = o ? 'auto' : '0px';
        onTransitionEnd?.();
        return;
      }

      const h = innerEl?.offsetHeight ?? 0;
      if (o) {
        root.style.height = '0px';
        const handle = () => {
          root.style.height = 'auto';
          root.removeEventListener('transitionend', handle);
          activeHandler = null;
          onTransitionEnd?.();
        };
        activeHandler = handle;
        raf1 = requestAnimationFrame(() => {
          raf1 = 0;
          root.style.height = `${h}px`;
          root.addEventListener('transitionend', handle);
        });
      } else {
        root.style.height = `${h}px`;
        const handle = () => {
          root.removeEventListener('transitionend', handle);
          activeHandler = null;
          onTransitionEnd?.();
        };
        activeHandler = handle;
        raf1 = requestAnimationFrame(() => {
          raf1 = 0;
          raf2 = requestAnimationFrame(() => {
            raf2 = 0;
            root.style.height = '0px';
            root.addEventListener('transitionend', handle);
          });
        });
      }
    }

    assignRef(props.ref, root);
  });
}
