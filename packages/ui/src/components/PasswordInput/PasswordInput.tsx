import { createIcon, Eye, EyeOff } from '../../internal/icons';
import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { uniqueId } from '../../utils/unique-id';
import { useUILabels } from '../../utils/use-i18n-optional';
import { InputWrapper } from '../_internal/InputWrapper';
import { assignRef } from '../../utils/merge-refs';
import { bindAriaDescribedBy, bindAriaRequired, hasError } from '../_internal/field-aria';
import type { PasswordInputProps } from './PasswordInput.types';
import './PasswordInput.css';

export function PasswordInput(userProps: PasswordInputProps = {}): HTMLDivElement {
  const props = useProps<PasswordInputProps>('PasswordInput', userProps);

  const id = uniqueId('password-input');
  const labels = useUILabels();
  let inputEl: HTMLInputElement | null = null;
  let toggleBtnEl: HTMLButtonElement | null = null;
  let visible = false;

  const updateIcon = () => {
    if (!toggleBtnEl) return;
    toggleBtnEl.replaceChildren(createIcon(visible ? EyeOff : Eye, { size: 16 }));
  };

  const buildChildren = () => adoptElement<HTMLDivElement>('div', (wrapper) => {
    wrapper.className = 'mkt-password-input';

    adoptElement<HTMLInputElement>('input', (input) => {
      inputEl = input;
      input.setAttribute('type', 'password');
      input.id = id;
      renderEffect(() => {
        input.className = mergeClasses('mkt-password-input__input', props.classNames?.input);
      });
      renderEffect(() => { input.dataset.size = props.size ?? 'md'; });

      const initial = props.value ?? props.defaultValue;
      if (initial != null) {
        input.setAttribute('value', initial);
        input.value = initial;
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

      bindAriaDescribedBy(input, id, props);
      renderEffect(() => {
        if (hasError(props.error)) {
          input.setAttribute('aria-invalid', 'true');
          input.setAttribute('aria-errormessage', `${id}-error`);
        } else {
          input.removeAttribute('aria-invalid');
          input.removeAttribute('aria-errormessage');
        }
      });

      const onInput = props.onInput;
      if (onInput) input.addEventListener('input', onInput as EventListener);
      const onChange = props.onChange;
      if (onChange) input.addEventListener('change', onChange as EventListener);
      const onBlur = props.onBlur;
      if (onBlur) input.addEventListener('blur', onBlur as EventListener);

      assignRef(props.ref, input as unknown as HTMLElement);
    });

    adoptElement<HTMLButtonElement>('button', (toggleBtn) => {
      toggleBtnEl = toggleBtn;
      toggleBtn.setAttribute('type', 'button');
      renderEffect(() => {
        toggleBtn.className = mergeClasses('mkt-password-input__toggle', props.classNames?.toggleButton);
      });
      toggleBtn.setAttribute('aria-label', labels.showPassword);
      if (!toggleBtn.firstChild) updateIcon();

      toggleBtn.addEventListener('click', () => {
        visible = !visible;
        if (inputEl) inputEl.setAttribute('type', visible ? 'text' : 'password');
        toggleBtn.setAttribute('aria-label', visible ? labels.hidePassword : labels.showPassword);
        updateIcon();
      });
    });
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

