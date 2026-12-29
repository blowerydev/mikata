import { createIcon, Close } from '../../internal/icons';
import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { uniqueId } from '../../utils/unique-id';
import { InputWrapper } from '../_internal/InputWrapper';
import { assignRef } from '../../utils/merge-refs';
import { bindAriaDescribedBy, bindAriaInvalid, bindAriaRequired, hasError } from '../_internal/field-aria';
import type { FileInputProps } from './FileInput.types';
import { useProps } from '../../theme/component-defaults';
import './FileInput.css';

function defaultFormat(files: File | File[]): string {
  if (Array.isArray(files)) {
    if (files.length === 0) return '';
    if (files.length === 1) return files[0].name;
    return `${files.length} files`;
  }
  return files.name;
}

export function FileInput(userProps: FileInputProps = {}): HTMLDivElement {
  const props = useProps<FileInputProps>('FileInput', userProps);

  const id = uniqueId('file-input');
  const multiple = !!props.multiple;
  const valueComponent = props.valueComponent;
  const leftSection = props.leftSection;

  let fileInputEl: HTMLInputElement | null = null;
  let triggerEl: HTMLButtonElement | null = null;
  let wrapperEl: HTMLDivElement | null = null;
  let clearEl: HTMLButtonElement | null = null;

  const renderValue = (files: File | File[] | null | undefined) => {
    if (!triggerEl) return;
    const trigger = triggerEl;
    trigger.replaceChildren();
    clearEl?.remove();
    clearEl = null;

    if (leftSection) {
      const section = document.createElement('span');
      section.className = mergeClasses('mkt-file-input__section', props.classNames?.section);
      section.appendChild(leftSection.cloneNode(true));
      trigger.appendChild(section);
    }

    const text = document.createElement('span');
    text.className = 'mkt-file-input__value';

    if (!files || (Array.isArray(files) && files.length === 0)) {
      text.dataset.placeholder = '';
      text.textContent = props.placeholder ?? 'Select file';
    } else {
      const rendered = valueComponent ? valueComponent(files) : defaultFormat(files);
      if (rendered instanceof Node) text.appendChild(rendered);
      else text.textContent = rendered;
    }
    trigger.appendChild(text);

    if (props.clearable && files && !(Array.isArray(files) && files.length === 0)) {
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'mkt-file-input__clear';
      clear.setAttribute('aria-label', 'Clear');
      clear.appendChild(createIcon(Close, { size: 12, strokeWidth: 1.5 }));
      clear.addEventListener('click', (e) => {
        e.stopPropagation();
        if (fileInputEl) fileInputEl.value = '';
        renderValue(null);
        props.onChange?.(null);
      });
      clearEl = clear;
      wrapperEl?.appendChild(clear);
    }
  };

  let current: File | File[] | null | undefined = props.value;

  const buildChildren = () => adoptElement<HTMLDivElement>('div', (wrapper) => {
    wrapperEl = wrapper;
    renderEffect(() => {
      wrapper.className = mergeClasses(
        'mkt-file-input',
        leftSection && 'mkt-file-input--has-left',
      );
    });

    adoptElement<HTMLInputElement>('input', (fileInput) => {
      fileInputEl = fileInput;
      fileInput.setAttribute('type', 'file');
      fileInput.className = 'mkt-file-input__native';
      fileInput.id = `${id}-native`;
      fileInput.tabIndex = -1;
      fileInput.setAttribute('aria-hidden', 'true');
      if (multiple) fileInput.setAttribute('multiple', '');
      renderEffect(() => {
        const a = props.accept;
        if (a) fileInput.setAttribute('accept', a);
        else fileInput.removeAttribute('accept');
      });
      renderEffect(() => {
        const c = props.capture;
        if (c) fileInput.setAttribute('capture', typeof c === 'string' ? c : '');
        else fileInput.removeAttribute('capture');
      });
      renderEffect(() => { fileInput.disabled = !!props.disabled; });

      fileInput.addEventListener('change', () => {
        const files = fileInput.files ? Array.from(fileInput.files) : [];
        let out: File | File[] | null;
        if (files.length === 0) out = null;
        else if (multiple) out = files;
        else out = files[0];
        current = out;
        renderValue(current);
        props.onChange?.(out);
      });
    });

    adoptElement<HTMLButtonElement>('button', (trigger) => {
      triggerEl = trigger;
      trigger.setAttribute('type', 'button');
      trigger.id = id;
      renderEffect(() => {
        trigger.className = mergeClasses('mkt-file-input__input', props.classNames?.input);
      });
      renderEffect(() => { trigger.dataset.size = props.size ?? 'md'; });
      renderEffect(() => { trigger.disabled = !!props.disabled; });
      bindAriaRequired(trigger, props);
      bindAriaInvalid(trigger, props);
      renderEffect(() => {
        if (hasError(props.error)) {
          trigger.setAttribute('aria-errormessage', `${id}-error`);
        } else {
          trigger.removeAttribute('aria-errormessage');
        }
      });
      bindAriaDescribedBy(trigger, id, props);

      // Only build the initial display when the trigger is empty.
      // On hydration the server already rendered the value/placeholder.
      if (!trigger.firstChild) renderValue(current);
      renderEffect(() => {
        const controlled = props.value;
        if (controlled !== undefined && controlled !== current) {
          current = controlled;
          renderValue(current);
        }
      });

      trigger.addEventListener('click', () => {
        if (!props.disabled && fileInputEl) fileInputEl.click();
      });

      assignRef(props.ref, trigger);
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

