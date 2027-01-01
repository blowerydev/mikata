import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { CodeProps } from './Code.types';
import { useProps } from '../../theme/component-defaults';
import './Code.css';

export function Code(userProps: CodeProps = {}): HTMLElement {
  const props = useProps<CodeProps>('Code', userProps);

  // `block`, `children` are structural - tag choice and content set
  // once at setup. Block mode produces <pre><code>..</code></pre>;
  // inline mode is a lone <code>.
  const block = props.block;

  function assignChildren(host: HTMLElement) {
    appendChildren(host, () => props.children);
  }

  if (block) {
    return adoptElement<HTMLElement>('pre', (pre) => {
      renderEffect(() => {
        pre.className = mergeClasses('mkt-code', 'mkt-code--block', props.class);
      });
      renderEffect(() => {
        if (props.color) pre.dataset.color = props.color;
        else delete pre.dataset.color;
      });
      adoptElement<HTMLElement>('code', (code) => {
        assignChildren(code);
      });

      assignRef(props.ref, pre);
    });
  }

  return adoptElement<HTMLElement>('code', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-code', props.class);
    });
    renderEffect(() => {
      if (props.color) el.dataset.color = props.color;
      else delete el.dataset.color;
    });
    assignChildren(el);

    assignRef(props.ref, el);
  });
}
