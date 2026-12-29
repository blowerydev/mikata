import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { Loader } from '../Loader';
import { assignRef } from '../../utils/merge-refs';
import type { LoadingOverlayProps } from './LoadingOverlay.types';
import { useProps } from '../../theme/component-defaults';
import './LoadingOverlay.css';

export function LoadingOverlay(userProps: LoadingOverlayProps = {}): HTMLElement {
  const props = useProps<LoadingOverlayProps>('LoadingOverlay', userProps);

  const loaderProps = props.loaderProps;

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-loading-overlay', props.class, props.classNames?.root);
    });
    renderEffect(() => {
      const visible = props.visible ?? true;
      root.setAttribute('aria-hidden', visible ? 'false' : 'true');
      if (visible) {
        delete root.dataset.hidden;
        root.setAttribute('aria-busy', 'true');
      } else {
        root.dataset.hidden = '';
        root.removeAttribute('aria-busy');
      }
    });
    renderEffect(() => {
      const z = props.zIndex;
      if (z != null) root.style.zIndex = String(z);
      else root.style.zIndex = '';
    });
    renderEffect(() => {
      if (props.radius) root.style.borderRadius = `var(--mkt-radius-${props.radius})`;
      else root.style.borderRadius = '';
    });

    adoptElement<HTMLDivElement>('div', (overlay) => {
      renderEffect(() => {
        overlay.className = mergeClasses('mkt-loading-overlay__overlay', props.classNames?.overlay);
      });
      renderEffect(() => {
        const b = props.blur ?? props.overlayBlur;
        if (b != null && b > 0) overlay.style.backdropFilter = `blur(${b}px)`;
        else overlay.style.backdropFilter = '';
      });
      renderEffect(() => {
        if (props.color != null) overlay.style.backgroundColor = props.color;
        else overlay.style.backgroundColor = '';
      });
      renderEffect(() => {
        if (props.opacity != null) overlay.style.opacity = String(props.opacity);
        else overlay.style.opacity = '';
      });
    });

    adoptElement<HTMLDivElement>('div', (loaderWrap) => {
      renderEffect(() => {
        loaderWrap.className = mergeClasses('mkt-loading-overlay__loader', props.classNames?.loader);
      });
      renderEffect(() => {
        const visible = props.visible ?? true;
        if (visible && !loaderWrap.firstChild) {
          loaderWrap.appendChild(Loader(loaderProps || { size: 'md' }));
        } else if (!visible && loaderWrap.firstChild) {
          loaderWrap.replaceChildren();
        }
      });
    });

    assignRef(props.ref, root);
  });
}
