import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import { bindAriaRequired } from '../_internal/field-aria';
import type { InputProps } from './Input.types';
import { useProps } from '../../theme/component-defaults';
import './Input.css';

export function Input(userProps: InputProps = {}): HTMLElement {
  const props = useProps<InputProps>('Input', userProps);

  const leftSection = props.leftSection;
  const rightSection = props.rightSection;
  const leftSectionPointerEvents = props.leftSectionPointerEvents ?? 'none';
  const rightSectionPointerEvents = props.rightSectionPointerEvents ?? 'none';
  const defaultValue = props.defaultValue;
  const onInput = props.onInput;
  const onChange = props.onChange;

  return adoptElement<HTMLElement>('div', (wrapper) => {
    renderEffect(() => {
      wrapper.className = mergeClasses('mkt-input', props.class, props.classNames?.root);
    });
    if (leftSection) wrapper.dataset.hasLeft = '';
    if (rightSection) wrapper.dataset.hasRight = '';
    renderEffect(() => {
      wrapper.style.setProperty('--_input-left-w', `${props.leftSectionWidth ?? 36}px`);
    });
    renderEffect(() => {
      wrapper.style.setProperty('--_input-right-w', `${props.rightSectionWidth ?? 36}px`);
    });

    if (leftSection) {
      adoptElement<HTMLSpanElement>('span', (section) => {
        renderEffect(() => {
          section.className = mergeClasses('mkt-input__section', 'mkt-input__section--left', props.classNames?.section);
        });
        section.style.pointerEvents = leftSectionPointerEvents;
        appendChildren(section, leftSection);
      });
    }

    adoptElement<HTMLInputElement>('input', (input) => {
      input.setAttribute('type', props.type ?? 'text');
      renderEffect(() => {
        input.className = mergeClasses('mkt-input__input', props.classNames?.input);
      });
      renderEffect(() => { input.dataset.size = props.size ?? 'md'; });
      if (props.id) input.id = props.id;
      if (defaultValue != null) {
        input.setAttribute('value', defaultValue);
        input.value = defaultValue;
      }
      renderEffect(() => {
        const v = props.value;
        if (v != null && input.value !== v) input.value = v;
      });
      renderEffect(() => {
        const p = props.placeholder;
        if (p) input.setAttribute('placeholder', p);
        else input.removeAttribute('placeholder');
      });
      renderEffect(() => { input.disabled = !!props.disabled; });
      bindAriaRequired(input, props);
      renderEffect(() => {
        if (props.invalid) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      });

      if (onInput) input.addEventListener('input', onInput as EventListener);
      if (onChange) input.addEventListener('change', onChange as EventListener);

      assignRef(props.ref, input);
    });

    if (rightSection) {
      adoptElement<HTMLSpanElement>('span', (section) => {
        renderEffect(() => {
          section.className = mergeClasses('mkt-input__section', 'mkt-input__section--right', props.classNames?.section);
        });
        section.style.pointerEvents = rightSectionPointerEvents;
        appendChildren(section, rightSection);
      });
    }
  });
}
