import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { uniqueId } from '../../utils/unique-id';
import { InputWrapper } from '../_internal/InputWrapper';
import { assignRef } from '../../utils/merge-refs';
import { bindAriaDescribedBy, bindAriaRequired, hasError } from '../_internal/field-aria';
import type { TimeInputProps } from './TimeInput.types';
import '../TextInput/TextInput.css';

/**
 * TimeInput - thin wrapper over a native `<input type="time">`. Browsers
 * render locale-aware hour/minute fields and handle 12/24h formatting
 * automatically based on the user's system. `withSeconds` toggles the
 * seconds field via the `step` attribute.
 */
export function TimeInput(userProps: TimeInputProps = {}): HTMLDivElement {
  const props = useProps<TimeInputProps>('TimeInput', userProps);

  const defaultValue = props.defaultValue;
  const onChange = props.onChange;

  const id = uniqueId('time-input');

  const buildWrapper = () =>
    adoptElement<HTMLDivElement>('div', (wrapper) => {
      wrapper.className = 'mkt-text-input';

      adoptElement<HTMLInputElement>('input', (input) => {
        input.type = 'time';
        input.id = id;
        renderEffect(() => {
          input.className = mergeClasses('mkt-text-input__input', props.classNames?.input);
        });
        renderEffect(() => { input.dataset.size = props.size ?? 'md'; });

        if (props.value == null && defaultValue != null) input.value = defaultValue;
        renderEffect(() => {
          const v = props.value;
          if (v != null && v !== input.value) input.value = v;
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
        renderEffect(() => { input.min = props.min ?? ''; });
        renderEffect(() => { input.max = props.max ?? ''; });
        renderEffect(() => {
          const step = props.step;
          if (step != null) input.step = String(step);
          else if (props.withSeconds) input.step = '1';
          else input.step = '';
        });

        if (onChange) {
          input.addEventListener('change', () => onChange(input.value));
          input.addEventListener('input', () => onChange(input.value));
        }

        assignRef(props.ref, input as unknown as HTMLDivElement);
      });
    });

  return InputWrapper({
    id,
    get label() { return props.label; },
    get description() { return props.description; },
    get error() { return props.error; },
    get required() { return props.required; },
    get size() { return props.size ?? 'md'; },
    get class() { return props.class; },
    get classNames() { return props.classNames; },
    children: buildWrapper,
  });
}

