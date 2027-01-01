import { signal, effect, renderEffect, getCurrentScope, onCleanup } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { createIcon, ChevronLeft, ChevronRight } from '../../internal/icons';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { useDirection } from '../../theme';
import { getMonthLabels, isBefore, isAfter } from '../_internal/dates';
import { assignRef } from '../../utils/merge-refs';
import type { MonthPickerProps } from './MonthPicker.types';
import './MonthPicker.css';
import '../Calendar/Calendar.css';

export function MonthPicker(userProps: MonthPickerProps = {}): HTMLElement {
  const props = useProps<MonthPickerProps>('MonthPicker', userProps);

  const value = props.value;
  const defaultValue = props.defaultValue ?? null;
  const date = props.date;
  const defaultDate = props.defaultDate;
  const locale = props.locale ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
  const onChange = props.onChange;
  const onDateChange = props.onDateChange;

  const direction = useDirection();

  const [year, setYear] = signal(
    (date ?? defaultDate ?? value ?? defaultValue ?? new Date()).getFullYear(),
  );
  const [selected, setSelected] = signal<Date | null>(value !== undefined ? value : defaultValue);

  effect(() => {
    if (props.value !== undefined) {
      setSelected(props.value);
      if (props.value) setYear(props.value.getFullYear());
    }
  });

  effect(() => {
    if (props.date !== undefined) setYear(props.date.getFullYear());
  });

  function updateYear(next: number) {
    setYear(next);
    onDateChange?.(new Date(next, 0, 1));
  }

  function monthDisabled(y: number, m: number): boolean {
    const minDate = props.minDate;
    const maxDate = props.maxDate;
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    if (minDate && isBefore(end, minDate)) return true;
    if (maxDate && isAfter(start, maxDate)) return true;
    return false;
  }

  function pick(y: number, m: number) {
    if (monthDisabled(y, m)) return;
    const d = new Date(y, m, 1);
    setSelected(d);
    onChange?.(d);
  }

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-month-picker', 'mkt-calendar', props.class, props.classNames?.root);
    });
    renderEffect(() => { root.dataset.size = props.size ?? 'md'; });

    adoptElement<HTMLDivElement>('div', (header) => {
      renderEffect(() => {
        header.className = mergeClasses('mkt-calendar__header', props.classNames?.header);
      });

      // DOM order stays [prev, label, next]: CSS flexbox reverses the visual order
      // in RTL and Calendar.css mirrors the chevrons.
      const prevBtn = adoptElement<HTMLButtonElement>('button');
      prevBtn.type = 'button';
      renderEffect(() => {
        prevBtn.className = mergeClasses('mkt-calendar__header-control', props.classNames?.headerControl);
      });
      prevBtn.setAttribute('aria-label', 'Previous year');
      appendChildren(prevBtn, createIcon(ChevronLeft, { size: 16 }));
      const handlePrevClick = () => updateYear(year() - 1);
      prevBtn.addEventListener('click', handlePrevClick);

      const label = adoptElement<HTMLButtonElement>('button');
      label.type = 'button';
      label.setAttribute('aria-live', 'polite');
      renderEffect(() => {
        label.className = mergeClasses('mkt-calendar__header-label', props.classNames?.headerLabel);
      });

      const nextBtn = adoptElement<HTMLButtonElement>('button');
      nextBtn.type = 'button';
      renderEffect(() => {
        nextBtn.className = mergeClasses('mkt-calendar__header-control', props.classNames?.headerControl);
      });
      nextBtn.setAttribute('aria-label', 'Next year');
      appendChildren(nextBtn, createIcon(ChevronRight, { size: 16 }));
      const handleNextClick = () => updateYear(year() + 1);
      nextBtn.addEventListener('click', handleNextClick);

      effect(() => {
        const minDate = props.minDate;
        const maxDate = props.maxDate;
        label.textContent = String(year());
        prevBtn.disabled = !!(minDate && isBefore(new Date(year() - 1, 11, 31), minDate));
        nextBtn.disabled = !!(maxDate && isAfter(new Date(year() + 1, 0, 1), maxDate));
      });

      if (getCurrentScope()) {
        onCleanup(() => {
          prevBtn.removeEventListener('click', handlePrevClick);
          nextBtn.removeEventListener('click', handleNextClick);
        });
      }
    });

    adoptElement<HTMLDivElement>('div', (grid) => {
      renderEffect(() => {
        grid.className = mergeClasses('mkt-month-picker__grid', props.classNames?.monthRow);
      });
      grid.setAttribute('role', 'grid');

      let rovingMonthKey: string | null = null;
      const syncRovingTabIndex = (preferredKey?: string | null) => {
        if (preferredKey !== undefined) rovingMonthKey = preferredKey;
        const buttons = Array.from(grid.querySelectorAll<HTMLButtonElement>('.mkt-month-picker__month'));
        const enabled = buttons.filter((b) => !b.disabled);
        const active =
          (rovingMonthKey ? enabled.find((b) => b.dataset.month === rovingMonthKey) : undefined) ??
          enabled.find((b) => b.dataset.selected !== undefined) ??
          enabled[0];
        for (const b of buttons) b.tabIndex = active && b === active ? 0 : -1;
      };

      effect(() => {
        grid.innerHTML = '';
        const labels = getMonthLabels(locale, 'short');
        const y = year();
        const sel = selected();
        const classNamesNow = props.classNames;
        let rowEl!: HTMLDivElement;
        for (let m = 0; m < 12; m++) {
          if (m % 3 === 0) {
            rowEl = document.createElement('div');
            rowEl.className = 'mkt-month-picker__row';
            rowEl.setAttribute('role', 'row');
            grid.appendChild(rowEl);
          }
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('role', 'gridcell');
          btn.tabIndex = -1;
          btn.className = mergeClasses('mkt-month-picker__month', classNamesNow?.month);
          btn.textContent = labels[m];
          btn.dataset.month = `${y}-${m}`;
          if (sel && sel.getFullYear() === y && sel.getMonth() === m) {
            btn.dataset.selected = '';
            btn.setAttribute('aria-selected', 'true');
          } else {
            btn.setAttribute('aria-selected', 'false');
          }
          if (monthDisabled(y, m)) btn.disabled = true;
          rowEl.appendChild(btn);
        }
        syncRovingTabIndex();
      });

      const getMonthFromTarget = (target: EventTarget | null): [number, number] | null => {
        const btn = target instanceof Element
          ? target.closest<HTMLButtonElement>('.mkt-month-picker__month')
          : null;
        if (!btn || btn.disabled || !grid.contains(btn) || !btn.dataset.month) return null;
        const [yStr, mStr] = btn.dataset.month.split('-');
        return [+yStr, +mStr];
      };

      const handleClick = (e: MouseEvent) => {
        const month = getMonthFromTarget(e.target);
        if (month) pick(month[0], month[1]);
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement;
        if (!target.dataset.month) return;
        const [yStr, mStr] = target.dataset.month.split('-');
        let y = +yStr, m = +mStr;
        const rtl = direction() === 'rtl';
        const delta: Record<string, number> = {
          ArrowRight: rtl ? -1 : 1,
          ArrowLeft: rtl ? 1 : -1,
          ArrowUp: -3,
          ArrowDown: 3,
        };
        if (delta[e.key] !== undefined) {
          m += delta[e.key];
          while (m < 0) { m += 12; y--; }
          while (m > 11) { m -= 12; y++; }
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick(y, m);
          return;
        } else if (e.key === 'Home') m = 0;
        else if (e.key === 'End') m = 11;
        else return;
        e.preventDefault();
        const nextKey = `${y}-${m}`;
        syncRovingTabIndex(nextKey);
        if (y !== year()) updateYear(y);
        requestAnimationFrame(() => {
          const targetEl = grid.querySelector(`[data-month="${nextKey}"]`) as HTMLElement | null;
          if (targetEl) {
            syncRovingTabIndex(nextKey);
            targetEl.focus();
          }
        });
      };

      grid.addEventListener('click', handleClick);
      grid.addEventListener('keydown', handleKeyDown);
      if (getCurrentScope()) {
        onCleanup(() => {
          grid.removeEventListener('click', handleClick);
          grid.removeEventListener('keydown', handleKeyDown);
        });
      }
    });

    assignRef(props.ref, root);
  });
}
