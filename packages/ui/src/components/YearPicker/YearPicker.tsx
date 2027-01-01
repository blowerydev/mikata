import { signal, effect, renderEffect, getCurrentScope, onCleanup } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { createIcon, ChevronLeft, ChevronRight } from '../../internal/icons';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { useDirection } from '../../theme';
import { getDecadeRange, isBefore, isAfter } from '../_internal/dates';
import { assignRef } from '../../utils/merge-refs';
import type { YearPickerProps } from './YearPicker.types';
import './YearPicker.css';
import '../Calendar/Calendar.css';

export function YearPicker(userProps: YearPickerProps = {}): HTMLElement {
  const props = useProps<YearPickerProps>('YearPicker', userProps);

  const value = props.value;
  const defaultValue = props.defaultValue ?? null;
  const date = props.date;
  const defaultDate = props.defaultDate;
  const onChange = props.onChange;
  const onDateChange = props.onDateChange;

  const direction = useDirection();

  const [decadeStart, setDecadeStart] = signal(
    getDecadeRange(
      (date ?? defaultDate ?? value ?? defaultValue ?? new Date()).getFullYear(),
    )[0],
  );
  const [selected, setSelected] = signal<Date | null>(value !== undefined ? value : defaultValue);

  effect(() => {
    if (props.value !== undefined) {
      setSelected(props.value);
      if (props.value) setDecadeStart(getDecadeRange(props.value.getFullYear())[0]);
    }
  });

  effect(() => {
    if (props.date !== undefined) setDecadeStart(getDecadeRange(props.date.getFullYear())[0]);
  });

  function updateDecade(start: number) {
    setDecadeStart(start);
    onDateChange?.(new Date(start, 0, 1));
  }

  function yearDisabled(y: number): boolean {
    const minDate = props.minDate;
    const maxDate = props.maxDate;
    if (minDate && isBefore(new Date(y, 11, 31), minDate)) return true;
    if (maxDate && isAfter(new Date(y, 0, 1), maxDate)) return true;
    return false;
  }

  function pick(y: number) {
    if (yearDisabled(y)) return;
    const d = new Date(y, 0, 1);
    setSelected(d);
    onChange?.(d);
  }

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-year-picker', 'mkt-calendar', props.class, props.classNames?.root);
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
      prevBtn.setAttribute('aria-label', 'Previous decade');
      appendChildren(prevBtn, createIcon(ChevronLeft, { size: 16 }));
      const handlePrevClick = () => updateDecade(decadeStart() - 10);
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
      nextBtn.setAttribute('aria-label', 'Next decade');
      appendChildren(nextBtn, createIcon(ChevronRight, { size: 16 }));
      const handleNextClick = () => updateDecade(decadeStart() + 10);
      nextBtn.addEventListener('click', handleNextClick);

      effect(() => {
        const minDate = props.minDate;
        const maxDate = props.maxDate;
        label.textContent = `${decadeStart()} - ${decadeStart() + 9}`;
        prevBtn.disabled = !!(minDate && isBefore(new Date(decadeStart() - 1, 11, 31), minDate));
        nextBtn.disabled = !!(maxDate && isAfter(new Date(decadeStart() + 10, 0, 1), maxDate));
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
        grid.className = mergeClasses('mkt-year-picker__grid', props.classNames?.monthRow);
      });
      grid.setAttribute('role', 'grid');

      let rovingYearKey: string | null = null;
      const syncRovingTabIndex = (preferredKey?: string | null) => {
        if (preferredKey !== undefined) rovingYearKey = preferredKey;
        const buttons = Array.from(grid.querySelectorAll<HTMLButtonElement>('.mkt-year-picker__year'));
        const enabled = buttons.filter((b) => !b.disabled);
        const active =
          (rovingYearKey ? enabled.find((b) => b.dataset.year === rovingYearKey) : undefined) ??
          enabled.find((b) => b.dataset.selected !== undefined) ??
          enabled.find((b) => b.dataset.outside === undefined) ??
          enabled[0];
        for (const b of buttons) b.tabIndex = active && b === active ? 0 : -1;
      };

      effect(() => {
        grid.innerHTML = '';
        const start = decadeStart();
        const sel = selected();
        const classNamesNow = props.classNames;
        // Show 12 years: one leading, a decade, one trailing (4x3 grid).
        let rowEl!: HTMLDivElement;
        for (let offset = -1; offset <= 10; offset++) {
          if ((offset + 1) % 3 === 0) {
            rowEl = document.createElement('div');
            rowEl.className = 'mkt-year-picker__row';
            rowEl.setAttribute('role', 'row');
            grid.appendChild(rowEl);
          }
          const y = start + offset;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('role', 'gridcell');
          btn.tabIndex = -1;
          btn.className = mergeClasses('mkt-year-picker__year', classNamesNow?.year);
          btn.textContent = String(y);
          btn.dataset.year = String(y);
          if (offset < 0 || offset > 9) btn.dataset.outside = '';
          if (sel && sel.getFullYear() === y) {
            btn.dataset.selected = '';
            btn.setAttribute('aria-selected', 'true');
          } else {
            btn.setAttribute('aria-selected', 'false');
          }
          if (yearDisabled(y)) btn.disabled = true;
          rowEl.appendChild(btn);
        }
        syncRovingTabIndex();
      });

      const getYearFromTarget = (target: EventTarget | null): number | null => {
        const btn = target instanceof Element
          ? target.closest<HTMLButtonElement>('.mkt-year-picker__year')
          : null;
        if (!btn || btn.disabled || !grid.contains(btn) || !btn.dataset.year) return null;
        const y = +btn.dataset.year;
        return Number.isNaN(y) ? null : y;
      };

      const handleClick = (e: MouseEvent) => {
        const y = getYearFromTarget(e.target);
        if (y !== null) pick(y);
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement;
        if (!target.dataset.year) return;
        let y = +target.dataset.year;
        const rtl = direction() === 'rtl';
        const delta: Record<string, number> = {
          ArrowRight: rtl ? -1 : 1,
          ArrowLeft: rtl ? 1 : -1,
          ArrowUp: -3,
          ArrowDown: 3,
        };
        if (delta[e.key] !== undefined) y += delta[e.key];
        else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick(y);
          return;
        } else return;
        e.preventDefault();
        const nextKey = String(y);
        syncRovingTabIndex(nextKey);
        const [newStart] = getDecadeRange(y);
        if (newStart !== decadeStart()) updateDecade(newStart);
        requestAnimationFrame(() => {
          const targetEl = grid.querySelector(`[data-year="${nextKey}"]`) as HTMLElement | null;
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
