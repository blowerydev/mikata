import { signal, effect, renderEffect, getCurrentScope, onCleanup } from '@mikata/reactivity';
import { _withoutHydration, createRef, adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { onClickOutside } from '../../utils/on-click-outside';
import { useProps } from '../../theme/component-defaults';
import { uniqueId } from '../../utils/unique-id';
import { useUILabels } from '../../utils/use-i18n-optional';
import { clampFloatingElement } from '../../utils/clamp-floating';
import { createIcon, Close } from '../../internal/icons';
import { InputWrapper } from '../_internal/InputWrapper';
import { DatePicker } from '../DatePicker';
import { MonthPicker } from '../MonthPicker';
import { YearPicker } from '../YearPicker';
import { formatDisplayDate } from '../_internal/dates';
import { assignRef } from '../../utils/merge-refs';
import { bindAriaDescribedBy, bindAriaInvalid, bindAriaRequired } from '../_internal/field-aria';
import type {
  DatePickerInputProps, MonthPickerInputProps, YearPickerInputProps,
} from './DatePickerInput.types';
import './DatePickerInput.css';

function formatDate(d: Date, locale: string, fmt?: Intl.DateTimeFormatOptions): string {
  return formatDisplayDate(d, locale, fmt);
}

function displayFor(
  value: Date | Date[] | [Date | null, Date | null] | null,
  type: 'default' | 'multiple' | 'range',
  locale: string,
  fmt?: Intl.DateTimeFormatOptions,
): string {
  if (value == null) return '';
  if (type === 'default' && value instanceof Date) return formatDate(value, locale, fmt);
  if (type === 'multiple' && Array.isArray(value)) {
    return (value as Date[]).map((d) => formatDate(d, locale, fmt)).join(', ');
  }
  if (type === 'range' && Array.isArray(value)) {
    const [s, e] = value as [Date | null, Date | null];
    if (s && e) return `${formatDate(s, locale, fmt)} - ${formatDate(e, locale, fmt)}`;
    if (s) return `${formatDate(s, locale, fmt)} - ...`;
  }
  return '';
}

type PickerInputShellProps = Pick<
  DatePickerInputProps,
  | 'label'
  | 'description'
  | 'error'
  | 'required'
  | 'placeholder'
  | 'disabled'
  | 'clearable'
  | 'size'
  | 'class'
  | 'classNames'
  | 'ref'
>;

interface PickerInputShellOptions<TValue> {
  id: string;
  props: PickerInputShellProps;
  selected: () => TValue;
  setSelected: (value: TValue) => void;
  onChange?: (value: TValue) => void;
  clearValue: TValue;
  placeholder: string;
  renderValue: (value: TValue) => string;
  renderPicker: (close: () => void) => Node;
}

function createPickerInputShell<TValue>({
  id,
  props,
  selected,
  setSelected,
  onChange,
  clearValue,
  placeholder,
  renderValue,
  renderPicker,
}: PickerInputShellOptions<TValue>): HTMLDivElement {
  const labels = useUILabels();
  const [open, setOpen] = signal(false);
  let dropdownEl: HTMLDivElement | null = null;
  let disposeClamp: (() => void) | undefined;
  const setOpenState = (next: boolean) => {
    setOpen(next);
    if (dropdownEl) dropdownEl.hidden = !next;
    disposeClamp?.();
    disposeClamp = next && dropdownEl ? clampFloatingElement(dropdownEl) : undefined;
  };
  const close = () => setOpenState(false);

  const buildContainer = () =>
    adoptElement<HTMLDivElement>('div', (container) => {
      renderEffect(() => {
        container.className = mergeClasses('mkt-picker-input', props.classNames?.root);
      });

      adoptElement<HTMLButtonElement>('button', (trigger) => {
        trigger.type = 'button';
        trigger.id = id;
        renderEffect(() => {
          trigger.className = mergeClasses('mkt-picker-input__trigger', props.classNames?.trigger);
        });
        renderEffect(() => { trigger.dataset.size = props.size ?? 'md'; });
        renderEffect(() => { trigger.disabled = !!props.disabled; });
        trigger.setAttribute('aria-haspopup', 'dialog');
        bindAriaRequired(trigger, props);
        bindAriaInvalid(trigger, props);
        bindAriaDescribedBy(trigger, id, props);
        trigger.addEventListener('click', () => { if (!props.disabled) setOpenState(!open()); });

        effect(() => {
          const str = renderValue(selected());
          trigger.replaceChildren();
          if (str) {
            trigger.textContent = str;
          } else {
            const ph = document.createElement('span');
            ph.className = mergeClasses('mkt-picker-input__placeholder', props.classNames?.placeholder);
            ph.textContent = props.placeholder ?? placeholder;
            trigger.appendChild(ph);
          }
          trigger.setAttribute('aria-expanded', String(open()));
        });
      });

      if (props.clearable) {
        adoptElement<HTMLButtonElement>('button', (clear) => {
          clear.type = 'button';
          renderEffect(() => {
            clear.className = mergeClasses('mkt-picker-input__clear', props.classNames?.clear);
          });
          clear.setAttribute('aria-label', labels.clear);
          if (!clear.firstChild) clear.appendChild(createIcon(Close, { size: 12, strokeWidth: 1.5 }));
          renderEffect(() => { clear.disabled = !!props.disabled; });
          renderEffect(() => { clear.hidden = selected() == null; });
          clear.addEventListener('mousedown', (e) => e.preventDefault());
          clear.addEventListener('click', (e) => {
            e.stopPropagation();
            if (props.disabled) return;
            setSelected(clearValue);
            onChange?.(clearValue);
            close();
          });
        });
      }

      adoptElement<HTMLDivElement>('div', (dropdown) => {
        dropdownEl = dropdown;
        renderEffect(() => {
          dropdown.className = mergeClasses('mkt-picker-input__dropdown', props.classNames?.dropdown);
        });
        dropdown.hidden = true;

        // Pickers draw their days again on every change, so hydration does too.
        dropdown.replaceChildren(_withoutHydration(() => renderPicker(close)));
        effect(() => { dropdown.hidden = !open(); });
      });

      const containerRef = createRef<HTMLElement>();
      containerRef(container);
      onClickOutside(containerRef, close);
      if (getCurrentScope()) {
        onCleanup(() => disposeClamp?.());
      }

      assignRef(props.ref, container);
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
    children: buildContainer,
  });
}

/**
 * DatePickerInput - button trigger + DatePicker dropdown. Supports the same
 * `type` modes as DatePicker (default / multiple / range).
 */
export function DatePickerInput(userProps: DatePickerInputProps = {}): HTMLDivElement {
  const props = useProps<DatePickerInputProps>('DatePickerInput', userProps);

  const type = props.type ?? 'default';
  const value = props.value;
  const defaultValue = props.defaultValue ?? null;
  const locale = props.locale ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
  const firstDayOfWeek = props.firstDayOfWeek;
  const closeOnChange = props.closeOnChange ?? true;
  const onChange = props.onChange;

  const id = uniqueId('date-picker-input');
  const [selected, setSelected] = signal<Date | Date[] | [Date | null, Date | null] | null>(
    value !== undefined ? value : defaultValue,
  );

  effect(() => {
    if (props.value !== undefined) setSelected(props.value);
  });

  return createPickerInputShell({
    id,
    props,
    selected,
    setSelected,
    onChange,
    clearValue: null,
    placeholder: 'Pick a date',
    renderValue: (current) => displayFor(current, type, locale, props.valueFormat),
    renderPicker: (close) => DatePicker({
      type,
      get value() { return selected() ?? undefined; },
      get minDate() { return props.minDate; },
      get maxDate() { return props.maxDate; },
      get excludeDate() { return props.excludeDate; },
      locale,
      firstDayOfWeek,
      get size() { return props.size ?? 'md'; },
      onChange: (v) => {
        setSelected(v);
        onChange?.(v);
        if (type === 'default' && closeOnChange) close();
      },
    }),
  });
}

/** Button trigger + MonthPicker dropdown. */
export function MonthPickerInput(userProps: MonthPickerInputProps = {}): HTMLDivElement {
  const props = useProps<MonthPickerInputProps>('MonthPickerInput', userProps);

  const value = props.value;
  const defaultValue = props.defaultValue ?? null;
  const locale = props.locale ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
  const closeOnChange = props.closeOnChange ?? true;
  const onChange = props.onChange;

  const id = uniqueId('month-picker-input');
  const [selected, setSelected] = signal<Date | null>(value !== undefined ? value : defaultValue);

  effect(() => {
    if (props.value !== undefined) setSelected(props.value);
  });

  return createPickerInputShell({
    id,
    props,
    selected,
    setSelected,
    onChange,
    clearValue: null,
    placeholder: 'Pick a month',
    renderValue: (current) =>
      current ? formatDate(current, locale, props.valueFormat ?? { year: 'numeric', month: 'long' }) : '',
    renderPicker: (close) => MonthPicker({
      get value() { return selected() ?? undefined; },
      get minDate() { return props.minDate; },
      get maxDate() { return props.maxDate; },
      locale,
      get size() { return props.size ?? 'md'; },
      onChange: (v) => {
        setSelected(v);
        onChange?.(v);
        if (closeOnChange) close();
      },
    }),
  });
}

/** Button trigger + YearPicker dropdown. */
export function YearPickerInput(userProps: YearPickerInputProps = {}): HTMLDivElement {
  const props = useProps<YearPickerInputProps>('YearPickerInput', userProps);

  const value = props.value;
  const defaultValue = props.defaultValue ?? null;
  const closeOnChange = props.closeOnChange ?? true;
  const onChange = props.onChange;

  const id = uniqueId('year-picker-input');
  const [selected, setSelected] = signal<Date | null>(value !== undefined ? value : defaultValue);
  const locale = props.locale ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');

  effect(() => {
    if (props.value !== undefined) setSelected(props.value);
  });

  return createPickerInputShell({
    id,
    props,
    selected,
    setSelected,
    onChange,
    clearValue: null,
    placeholder: 'Pick a year',
    renderValue: (current) =>
      current ? formatDate(current, locale, props.valueFormat ?? { year: 'numeric' }) : '',
    renderPicker: (close) => YearPicker({
      get value() { return selected() ?? undefined; },
      get minDate() { return props.minDate; },
      get maxDate() { return props.maxDate; },
      get size() { return props.size ?? 'md'; },
      onChange: (v) => {
        setSelected(v);
        onChange?.(v);
        if (closeOnChange) close();
      },
    }),
  });
}
