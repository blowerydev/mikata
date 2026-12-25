import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { assignRef } from '../../utils/merge-refs';
import type { FileButtonProps } from './FileButton.types';
import { useProps } from '../../theme/component-defaults';

export function FileButton(userProps: FileButtonProps): DocumentFragment {
  const props = useProps<FileButtonProps>('FileButton', userProps);

  const children = props.children;
  const multiple = props.multiple;
  const onChange = props.onChange;
  const resetRef = props.resetRef;

  // The caller's `_insert` flattens this fragment into the parent's
  // children, for both hydration and fresh render.
  const frag = document.createDocumentFragment();

  // `children()` runs before the input is created so hydration adopts the
  // two in DOM order. `openFn` is assigned once the input exists.
  let openFn: () => void = () => {};
  const trigger = children(() => openFn());

  const input = adoptElement<HTMLInputElement>('input', (inp) => {
    inp.setAttribute('type', 'file');
    inp.style.display = 'none';
    if (multiple) inp.setAttribute('multiple', '');

    renderEffect(() => {
      const accept = props.accept;
      if (accept) inp.setAttribute('accept', accept);
      else inp.removeAttribute('accept');
    });
    renderEffect(() => {
      const capture = props.capture;
      if (capture) inp.setAttribute('capture', typeof capture === 'string' ? capture : '');
      else inp.removeAttribute('capture');
    });
    renderEffect(() => {
      const name = props.name;
      if (name) inp.setAttribute('name', name);
      else inp.removeAttribute('name');
    });
    renderEffect(() => {
      const form = props.form;
      if (form) inp.setAttribute('form', form);
      else inp.removeAttribute('form');
    });
    renderEffect(() => { inp.disabled = !!props.disabled; });

    inp.addEventListener('change', () => {
      const files = inp.files ? Array.from(inp.files) : [];
      if (files.length === 0) onChange(null);
      else if (multiple) onChange(files);
      else onChange(files[0]);
    });

    openFn = () => {
      if (!props.disabled) inp.click();
    };

    assignRef(props.ref, inp);

    if (resetRef) {
      resetRef.current = () => {
        inp.value = '';
      };
    }
  });

  frag.appendChild(trigger);
  frag.appendChild(input);
  return frag;
}
