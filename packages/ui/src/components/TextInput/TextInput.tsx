import { getCurrentScope, onCleanup, renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { uniqueId } from '../../utils/unique-id';
import { InputWrapper } from '../_internal/InputWrapper';
import { assignRef } from '../../utils/merge-refs';
import { bindAriaDescribedBy, bindAriaRequired, hasError } from '../_internal/field-aria';
import type { TextInputProps } from './TextInput.types';
import './TextInput.css';

export function TextInput(userProps: TextInputProps = {}): HTMLDivElement {
  const props = useProps<TextInputProps>('TextInput', userProps);

  const id = props.id ?? uniqueId('text-input');

  // left/right sections are fixed at mount — swapping them between
  // renders isn't a supported prop shape, and locking it up front lets
  // us produce a stable subtree for hydration to adopt.
  const leftSection = props.leftSection;
  const rightSection = props.rightSection;

  // Factory: InputWrapper runs this inside its own setup callback so
  // nested `adoptElement` calls adopt from the right cursor position
  // (after the label/description slots InputWrapper emits first).
  const buildChildren = () => adoptElement<HTMLDivElement>('div', (w) => {
    renderEffect(() => {
      w.className = mergeClasses(
        'mkt-text-input',
        leftSection && 'mkt-text-input--has-left',
        rightSection && 'mkt-text-input--has-right',
      );
    });

    if (leftSection) {
      adoptElement<HTMLSpanElement>('span', (section) => {
        section.className = 'mkt-text-input__section mkt-text-input__section--left';
        renderEffect(() => {
          section.style.pointerEvents = props.leftSectionPointerEvents ?? 'none';
          if (props.leftSectionWidth) {
            section.style.width = props.leftSectionWidth;
            w.style.setProperty('--_ti-left-w', props.leftSectionWidth);
          } else {
            section.style.width = '';
            w.style.removeProperty('--_ti-left-w');
          }
        });
        // Only append on fresh render - on hydration the icon is
        // already sitting inside the adopted section.
        if (!section.firstChild) section.appendChild(leftSection);
      });
    }

    adoptElement<HTMLInputElement>('input', (input) => {
      // setAttribute so the type attribute lands in SSR HTML. The shim's
      // property setter doesn't reflect to the attribute bag.
      renderEffect(() => { input.setAttribute('type', props.type ?? 'text'); });
      input.id = id;
      renderEffect(() => {
        input.className = mergeClasses('mkt-text-input__input', props.classNames?.input);
      });
      renderEffect(() => { input.dataset.size = props.size ?? 'md'; });

      // Initial value: use setAttribute so SSR HTML includes the
      // `value` attribute (property-only sets don't survive the shim).
      const initialValue = props.value ?? props.defaultValue;
      if (initialValue != null) {
        input.setAttribute('value', initialValue);
        input.value = initialValue;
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
      renderEffect(() => {
        if (props.name) input.setAttribute('name', props.name);
        else input.removeAttribute('name');
      });
      renderEffect(() => {
        if (props.autoComplete) input.setAttribute('autocomplete', props.autoComplete);
        else input.removeAttribute('autocomplete');
      });
      renderEffect(() => {
        if (props.maxLength != null) input.setAttribute('maxlength', String(props.maxLength));
        else input.removeAttribute('maxlength');
      });
      renderEffect(() => { input.readOnly = !!props.readOnly; });
      renderEffect(() => { input.disabled = !!props.disabled; });
      bindAriaRequired(input, props);

      bindAriaDescribedBy(input, id, props);
      renderEffect(() => {
        const invalid = hasError(props.error) || !!props['aria-invalid'];
        if (invalid) {
          if (hasError(props.error)) input.setAttribute('aria-errormessage', `${id}-error`);
          else input.removeAttribute('aria-errormessage');
          input.setAttribute('aria-invalid', 'true');
        } else {
          input.removeAttribute('aria-errormessage');
          input.removeAttribute('aria-invalid');
        }
      });

      const onInput = props.onInput;
      if (onInput) {
        input.addEventListener('input', onInput as EventListener);
        if (getCurrentScope()) {
          onCleanup(() => input.removeEventListener('input', onInput as EventListener));
        }
      }
      const onChange = props.onChange;
      if (onChange) {
        input.addEventListener('change', onChange as EventListener);
        if (getCurrentScope()) {
          onCleanup(() => input.removeEventListener('change', onChange as EventListener));
        }
      }
      const onBlur = props.onBlur;
      if (onBlur) {
        input.addEventListener('blur', onBlur as EventListener);
        if (getCurrentScope()) {
          onCleanup(() => input.removeEventListener('blur', onBlur as EventListener));
        }
      }

      assignRef(props.ref, input);
    });

    if (rightSection) {
      adoptElement<HTMLSpanElement>('span', (section) => {
        section.className = 'mkt-text-input__section mkt-text-input__section--right';
        renderEffect(() => {
          section.style.pointerEvents = props.rightSectionPointerEvents ?? 'none';
          if (props.rightSectionWidth) {
            section.style.width = props.rightSectionWidth;
            w.style.setProperty('--_ti-right-w', props.rightSectionWidth);
          } else {
            section.style.width = '';
            w.style.removeProperty('--_ti-right-w');
          }
        });
        if (!section.firstChild) section.appendChild(rightSection);
      });
    }
  });

  return InputWrapper({
    id,
    get label() { return props.label; },
    get description() { return props.description; },
    get error() { return props.error; },
    get required() { return props.required; },
    get size() { return props.size; },
    get class() { return props.class; },
    get classNames() { return props.classNames; },
    children: buildChildren,
  });
}

