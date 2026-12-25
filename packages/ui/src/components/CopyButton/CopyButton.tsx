import { getCurrentScope, onCleanup, renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import { copyText } from '../../utils/create-clipboard';
import type { CopyButtonProps } from './CopyButton.types';
import { useProps } from '../../theme/component-defaults';

/**
 * Render-prop wrapper that provides a `copy` function and a `copied`
 * flag. Swaps its child when `copied` toggles.
 */
export function CopyButton(userProps: CopyButtonProps): HTMLElement {
  const props = useProps<CopyButtonProps>('CopyButton', userProps);
  const children = props.children;

  let copied = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return adoptElement<HTMLElement>('span', (wrapper) => {
    renderEffect(() => {
      wrapper.className = mergeClasses('mkt-copy-button', props.class);
    });
    wrapper.style.display = 'contents';

    const render = () => {
      const node = children({ copy, copied });
      // While hydrating, a compiled child adopts the server's node and is
      // already in place.
      if (node.parentNode !== wrapper) wrapper.replaceChildren(node);
    };

    const copy = () => {
      const done = () => {
        copied = true;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          copied = false;
          render();
        }, props.timeout ?? 1000);
        props.onCopy?.(props.value);
        render();
      };
      void copyText(props.value).then(done, () => {});
    };

    // Also needed on hydration, to attach the child's event handlers.
    render();

    if (getCurrentScope()) onCleanup(() => clearTimeout(timer));
    assignRef(props.ref, wrapper);
  });
}
