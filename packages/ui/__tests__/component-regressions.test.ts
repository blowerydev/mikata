import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createScope, flushSync, signal } from '@mikata/reactivity';
import { _createComponent, hydrate, render } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { ActionIcon } from '../src/components/ActionIcon';
import { Button } from '../src/components/Button';
import { Calendar } from '../src/components/Calendar';
import { Collapse } from '../src/components/Collapse';
import { CopyButton } from '../src/components/CopyButton';
import { DatePicker } from '../src/components/DatePicker';
import { Divider } from '../src/components/Divider';
import { FileButton } from '../src/components/FileButton';
import { FileInput } from '../src/components/FileInput';
import { Flex } from '../src/components/Flex';
import { Grid, GridCol } from '../src/components/Grid';
import { LoadingOverlay } from '../src/components/LoadingOverlay';
import { Modal } from '../src/components/Modal';
import { MonthPicker } from '../src/components/MonthPicker';
import { MultiSelect } from '../src/components/MultiSelect';
import { NavLink } from '../src/components/NavLink';
import { PinInput } from '../src/components/PinInput';
import { Popover } from '../src/components/Popover';
import { Radio } from '../src/components/Radio';
import { RangeSlider } from '../src/components/RangeSlider';
import { Rating } from '../src/components/Rating';
import { RingProgress } from '../src/components/RingProgress';
import { Select } from '../src/components/Select';
import { Space } from '../src/components/Space';
import { Switch } from '../src/components/Switch';
import { TagsInput } from '../src/components/TagsInput';
import { TextInput } from '../src/components/TextInput';
import { TimeInput } from '../src/components/TimeInput';
import { Tree } from '../src/components/Tree';
import { VirtualList } from '../src/components/VirtualList';
import { YearPicker } from '../src/components/YearPicker';
import { ThemeProvider, createTheme, defaultTheme, darkTheme, useDirection, useTheme } from '../src/theme';
import { applyThemeToDocument } from '../src/theme/apply-document';
import { applyThemeToPortal } from '../src/utils/get-color-scheme';
import { clampFloatingElement } from '../src/utils/clamp-floating';
import { createClipboard } from '../src/utils/create-clipboard';
import { uniqueId } from '../src/utils/unique-id';

let container: HTMLElement;
let dispose: (() => void) | undefined;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mount(build: () => Node) {
  dispose = render(build, container);
}

async function hydrateFromServer(build: () => Node) {
  const { html } = await renderToString(build);
  // On a real server the id counter keeps growing between requests.
  uniqueId();
  container.innerHTML = html;
  dispose = hydrate(build, container);
}

describe('CopyButton', () => {
  const trigger = ({ copy, copied }: { copy: () => void; copied: boolean }) => {
    const button = document.createElement('button');
    button.textContent = copied ? 'Copied' : 'Copy';
    button.addEventListener('click', copy);
    return button;
  };

  it('works after hydration', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await hydrateFromServer(() => CopyButton({ value: 'text', children: trigger }));
    expect(container.querySelectorAll('button')).toHaveLength(1);
    container.querySelector('button')!.click();
    await vi.waitFor(() => expect(container.textContent).toBe('Copied'));
    expect(writeText).toHaveBeenCalledWith('text');
  });

  it('applies class and ref to its wrapper', () => {
    const ref = vi.fn();
    mount(() => CopyButton({ value: '', children: trigger, class: 'mine', ref }));
    expect(ref).toHaveBeenCalledWith(container.querySelector('.mkt-copy-button.mine'));
  });
});

it('FileButton passes its input to ref', () => {
  const ref = vi.fn();
  mount(() => FileButton({ children: () => document.createElement('button'), onChange() {}, ref }));
  expect(ref).toHaveBeenCalledWith(container.querySelector('input'));
});

describe.each([
  ['Calendar', () => Calendar({ defaultValue: new Date(2024, 0, 15) })],
  ['DatePicker', () => DatePicker({ defaultValue: new Date(2024, 0, 15) })],
])('%s', (_, build) => {
  it('still marks the selected day after leaving its month and coming back', () => {
    mount(build);
    const selected = () => container.querySelector('[data-selected]')?.textContent;
    const go = (label: string) => {
      container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click();
      flushSync();
    };
    expect(selected()).toBe('15');
    go('Next month');
    expect(selected()).toBeUndefined();
    go('Previous month');
    expect(selected()).toBe('15');
  });

  it('keeps aria-selected on every day of a new month', () => {
    mount(build);
    container.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!.click();
    flushSync();
    expect(container.querySelector('button[role="gridcell"]:not([aria-selected])')).toBeNull();
  });
});

it('Rating responds to clicks and hovering after hydration', async () => {
  const onChange = vi.fn();
  const onHover = vi.fn();
  await hydrateFromServer(() => Rating({ defaultValue: 1, onChange, onHover }));
  const fourth = container.querySelectorAll('input')[3]!;
  fourth.click();
  expect(onChange).toHaveBeenCalledWith(4);
  container.querySelectorAll('label')[2]!.dispatchEvent(new MouseEvent('mouseenter'));
  expect(onHover).toHaveBeenCalledWith(3);
});

it('TimeInput reports each edit once', () => {
  const onChange = vi.fn();
  mount(() => TimeInput({ onChange }));
  const input = container.querySelector('input')!;
  input.value = '10:30';
  // What browsers dispatch for one edit of a time field.
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith('10:30');
});

it('RingProgress accepts theme palettes as well as CSS colors', () => {
  mount(() =>
    RingProgress({ sections: [{ value: 10, color: 'brand' }, { value: 10, color: '#f00' }, { value: 10, color: 'red' }] }),
  );
  const strokes = [...container.querySelectorAll('circle')].slice(1).map((c) => c.getAttribute('stroke'));
  // An undefined palette falls back to the name itself, which may be a CSS color.
  expect(strokes).toEqual(['var(--mkt-color-brand-6, brand)', '#f00', 'var(--mkt-color-red-6, red)']);
});

describe('direction from a theme getter', () => {
  it('is kept inside another provider, and follows the getter', () => {
    const [theme, setTheme] = signal(createTheme({ direction: 'rtl' }));
    let direction!: () => string;
    const Child = () => {
      direction = useDirection();
      return document.createElement('p');
    };
    mount(() =>
      _createComponent(ThemeProvider, {
        get children() {
          return _createComponent(ThemeProvider, {
            theme,
            get children() {
              return _createComponent(Child, {});
            },
          });
        },
      }),
    );
    flushSync();
    expect(direction()).toBe('rtl');
    setTheme(createTheme({ direction: 'ltr' }));
    flushSync();
    expect(direction()).toBe('ltr');
  });
});

it('clampFloatingElement keeps its shift when it measures again', async () => {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const element = document.createElement('div');
  const shift = () => element.style.getPropertyValue('--mkt-floating-shift-x');
  // Placed 20px past the left edge, plus whatever shift is applied.
  vi.spyOn(element, 'getBoundingClientRect').mockImplementation(() => {
    const left = -20 + (parseFloat(shift()) || 0);
    return { left, right: left + 100, top: 50, bottom: 80 } as DOMRect;
  });
  const stop = clampFloatingElement(element);
  await frame();
  expect(shift()).toBe('28px');
  window.dispatchEvent(new Event('resize'));
  await frame();
  expect(shift()).toBe('28px');
  stop();
});

it('createClipboard reports a failed execCommand copy', async () => {
  vi.stubGlobal('navigator', {});
  document.execCommand = vi.fn(() => false);
  const scope = createScope(() => {});
  const clipboard = createClipboard();
  await clipboard.copy('text');
  expect(clipboard.copied()).toBe(false);
  expect(clipboard.error()).toBeInstanceOf(Error);
  scope.dispose();
});

describe('Phase A UI/UX regressions', () => {
  it('defines bg-hover and bg-elevated semantic tokens in light and dark themes', () => {
    expect(defaultTheme['color-bg-hover']).toBeTruthy();
    expect(defaultTheme['color-bg-elevated']).toBeTruthy();
    expect(darkTheme['color-bg-hover']).toBeTruthy();
    expect(darkTheme['color-bg-elevated']).toBeTruthy();
  });

  it('applyThemeToDocument sets data-mkt-theme and colorScheme, and applyThemeToPortal copies theme + sets data-mkt-theme', () => {
    const scope = createScope(() => {
      applyThemeToDocument({ scheme: 'dark' });
    });
    expect(document.documentElement.hasAttribute('data-mkt-theme')).toBe(true);
    expect(document.documentElement.getAttribute('data-mkt-color-scheme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    const portal = document.createElement('div');
    applyThemeToPortal(portal);
    expect(portal.hasAttribute('data-mkt-theme')).toBe(true);
    expect(portal.getAttribute('data-mkt-color-scheme')).toBe('dark');

    scope.dispose();
    document.documentElement.removeAttribute('data-mkt-theme');
    document.documentElement.removeAttribute('data-mkt-color-scheme');
    document.documentElement.style.colorScheme = '';
  });

  it('keeps toast containers interactive (not inert) while a Modal is open', () => {
    const toastContainer = document.createElement('div');
    toastContainer.className = 'mkt-toast-container';
    document.body.appendChild(toastContainer);

    mount(() => Modal({ title: 'Dialog', onClose: () => {}, children: document.createElement('div') }));
    expect(toastContainer.hasAttribute('inert')).toBe(false);
    expect(container.hasAttribute('inert')).toBe(true);

    toastContainer.remove();
  });

  it('uses currentColor for Button and reactive ActionIcon loaders', () => {
    const [loading, setLoading] = signal(false);
    mount(() => {
      const wrap = document.createElement('div');
      wrap.appendChild(Button({ variant: 'filled', loading: true, children: 'Save' }));
      wrap.appendChild(ActionIcon({ get loading() { return loading(); }, 'aria-label': 'Refresh' }));
      return wrap;
    });

    const btnLoader = container.querySelector('.mkt-button__loader .mkt-loader') as HTMLElement;
    expect(btnLoader?.dataset.color).toBe('currentColor');

    const ai = container.querySelector('.mkt-action-icon') as HTMLButtonElement;
    expect(ai.disabled).toBe(false);
    expect(ai.querySelector('.mkt-loader')).toBeNull();

    setLoading(true);
    flushSync();
    expect(ai.disabled).toBe(true);
    expect(ai.getAttribute('aria-busy')).toBe('true');
    const aiLoader = ai.querySelector('.mkt-action-icon__loader .mkt-loader') as HTMLElement;
    expect(aiLoader?.dataset.color).toBe('currentColor');

    setLoading(false);
    flushSync();
    expect(ai.disabled).toBe(false);
    expect(ai.querySelector('.mkt-loader')).toBeNull();
  });

  it('does not call Popover onClose on Escape or outside click while closed', () => {
    const [opened, setOpened] = signal(false);
    const onClose = vi.fn();
    mount(() => Popover({
      target: document.createElement('button'),
      children: document.createElement('div'),
      get opened() { return opened(); },
      onClose,
    }));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();

    setOpened(true);
    flushSync();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stops Tree keydown events from bubbling from nested child items to ancestors', () => {
    const onSelect = vi.fn();
    mount(() => Tree({
      data: [{ value: 'parent', label: 'Parent', children: [{ value: 'child', label: 'Child' }] }],
      defaultExpanded: ['parent'],
      onSelect,
    }));

    const items = container.querySelectorAll<HTMLElement>('[role="treeitem"]');
    const parent = items[0]!;
    const child = items[1]!;
    child.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('child', expect.objectContaining({ value: 'child' }));
    expect(parent.getAttribute('aria-expanded')).toBe('true');
  });

  it('fires onClick on leaf NavLink items and respects disabled', () => {
    const onClick = vi.fn();
    const disabledClick = vi.fn();
    mount(() => {
      const wrap = document.createElement('div');
      wrap.appendChild(NavLink({ label: 'Overview', onClick }));
      wrap.appendChild(NavLink({ label: 'Locked', disabled: true, onClick: disabledClick }));
      return wrap;
    });

    const buttons = container.querySelectorAll<HTMLButtonElement>('.mkt-navlink');
    buttons[0]!.click();
    buttons[1]!.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(disabledClick).not.toHaveBeenCalled();
  });

  it('resolves getter-backed error props in Radio, Switch, Select, MultiSelect, TagsInput, and PinInput', () => {
    const [err, setErr] = signal<string | undefined>(undefined);
    mount(() => {
      const wrap = document.createElement('div');
      wrap.appendChild(Radio({ label: 'Opt', error: () => err() }));
      wrap.appendChild(Switch({ label: 'Toggle', error: () => err() }));
      wrap.appendChild(Select({ label: 'Role', data: [{ value: 'a', label: 'A' }], error: () => err() }));
      wrap.appendChild(MultiSelect({ label: 'Tags', data: ['a'], error: () => err() }));
      wrap.appendChild(TagsInput({ label: 'Labels', error: () => err() }));
      wrap.appendChild(PinInput({ error: () => err() }));
      return wrap;
    });

    const radioErr = container.querySelector('.mkt-radio__error') as HTMLElement;
    const switchErr = container.querySelector('.mkt-switch__error') as HTMLElement;
    const selectEl = container.querySelector('select') as HTMLSelectElement;
    const msControl = container.querySelector('.mkt-multi-select') as HTMLElement;
    const tiControl = container.querySelector('.mkt-tags-input') as HTMLElement;
    const pinRoot = container.querySelector('.mkt-pin-input') as HTMLElement;

    expect(radioErr.hidden).toBe(true);
    expect(switchErr.hidden).toBe(true);
    expect(selectEl.hasAttribute('aria-invalid')).toBe(false);
    expect(msControl.hasAttribute('data-invalid')).toBe(false);
    expect(tiControl.hasAttribute('data-invalid')).toBe(false);
    expect(pinRoot.hasAttribute('data-error')).toBe(false);

    setErr('Required field');
    flushSync();
    expect(radioErr.hidden).toBe(false);
    expect(radioErr.textContent).toBe('Required field');
    expect(switchErr.hidden).toBe(false);
    expect(switchErr.textContent).toBe('Required field');
    expect(selectEl.getAttribute('aria-invalid')).toBe('true');
    expect(msControl.hasAttribute('data-invalid')).toBe(true);
    expect(tiControl.hasAttribute('data-invalid')).toBe(true);
    expect(pinRoot.hasAttribute('data-error')).toBe(true);

    setErr(undefined);
    flushSync();
    expect(radioErr.hidden).toBe(true);
    expect(switchErr.hidden).toBe(true);
    expect(selectEl.hasAttribute('aria-invalid')).toBe(false);
    expect(msControl.hasAttribute('data-invalid')).toBe(false);
    expect(tiControl.hasAttribute('data-invalid')).toBe(false);
    expect(pinRoot.hasAttribute('data-error')).toBe(false);
  });

  it('toggles inert on Collapse and completes immediately when duration is 0', () => {
    const [open, setOpen] = signal(false);
    const onTransitionEnd = vi.fn();
    mount(() => Collapse({
      in: open,
      duration: 0,
      onTransitionEnd,
      children: document.createElement('button'),
    }));

    const root = container.querySelector('.mkt-collapse') as HTMLElement;
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.hasAttribute('inert')).toBe(true);

    setOpen(true);
    flushSync();
    expect(root.getAttribute('aria-hidden')).toBe('false');
    expect(root.hasAttribute('inert')).toBe(false);
    expect(root.style.height).toBe('auto');
    expect(onTransitionEnd).toHaveBeenCalledTimes(1);

    setOpen(false);
    flushSync();
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.hasAttribute('inert')).toBe(true);
    expect(root.style.height).toBe('0px');
    expect(onTransitionEnd).toHaveBeenCalledTimes(2);
  });
});

describe('Phase B UI/UX foundation', () => {
  it('reacts to OS prefers-color-scheme changes in ThemeProvider colorScheme="auto"', () => {
    let listener: ((e: MediaQueryListEvent) => void) | undefined;
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => { listener = fn; },
      removeEventListener: vi.fn(),
    })));

    mount(() => ThemeProvider({ colorScheme: 'auto', children: document.createElement('div') }));
    const root = container.querySelector('[data-mkt-theme]') as HTMLElement;
    expect(root.getAttribute('data-mkt-color-scheme')).toBe('light');

    listener?.({ matches: true } as MediaQueryListEvent);
    flushSync();
    expect(root.getAttribute('data-mkt-color-scheme')).toBe('dark');
  });

  it('propagates live ThemeProvider scheme and direction changes to mounted portals', async () => {
    let setScheme!: (s: 'light' | 'dark') => void;
    let setDir!: (d: 'ltr' | 'rtl') => void;
    const portal = document.createElement('div');
    document.body.appendChild(portal);

    const Probe = () => {
      const ctx = useTheme();
      setScheme = ctx.setColorScheme;
      setDir = ctx.setDirection;
      return document.createElement('span');
    };

    mount(() => {
      const tree = _createComponent(ThemeProvider, {
        colorScheme: 'light',
        direction: 'ltr',
        get children() { return _createComponent(Probe, {}); },
      });
      return tree;
    });
    // Wait a tick for provider mount, then attach portal observation in a scope
    const scope = createScope(() => applyThemeToPortal(portal));
    expect(portal.getAttribute('data-mkt-color-scheme')).toBe('light');
    expect(portal.getAttribute('dir')).toBe('ltr');

    setScheme('dark');
    setDir('rtl');
    flushSync();
    await new Promise((r) => setTimeout(r, 0));

    expect(portal.getAttribute('data-mkt-color-scheme')).toBe('dark');
    expect(portal.getAttribute('dir')).toBe('rtl');
    scope.dispose();
    portal.remove();
  });

  it('flips floating data-position from bottom to top when overflowing the bottom edge', async () => {
    const parent = document.createElement('div');
    const el = document.createElement('div');
    el.dataset.position = 'bottom';
    parent.appendChild(el);
    document.body.appendChild(parent);

    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 300, configurable: true });
    vi.spyOn(parent, 'getBoundingClientRect').mockReturnValue({
      left: 100, right: 200, top: 240, bottom: 270, width: 100, height: 30,
    } as DOMRect);
    vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => {
      if (el.dataset.position === 'bottom') {
        return { left: 100, right: 220, top: 274, bottom: 374, width: 120, height: 100 } as DOMRect;
      }
      return { left: 100, right: 220, top: 136, bottom: 236, width: 120, height: 100 } as DOMRect;
    });

    const stop = clampFloatingElement(el);
    await new Promise((r) => requestAnimationFrame(r));
    expect(el.dataset.position).toBe('top');
    stop();
    expect(el.dataset.position).toBe('bottom');
    parent.remove();
  });

  it('uses roving tabindex, full-date aria-labels, columnheaders, and stable RTL header order in Calendar/DatePicker/MonthPicker/YearPicker', () => {
    mount(() => ThemeProvider({
      direction: 'rtl',
      children: [
        Calendar({ defaultValue: new Date(2026, 5, 15) }),
        DatePicker({ defaultValue: new Date(2026, 5, 15) }),
        MonthPicker({ defaultValue: new Date(2026, 5, 1) }),
        YearPicker({ defaultValue: new Date(2026, 0, 1) }),
      ],
    }));

    const calendars = container.querySelectorAll('.mkt-calendar');
    // Calendar & DatePicker each have exactly 1 tabbable day cell
    for (const cal of [calendars[0]!, calendars[1]!]) {
      const tabbable = cal.querySelectorAll('.mkt-calendar__day[tabindex="0"]');
      expect(tabbable).toHaveLength(1);
      expect(tabbable[0]!.textContent).toBe('15');
      expect(tabbable[0]!.getAttribute('aria-label')).toContain('2026');
      expect(cal.querySelectorAll('[role="columnheader"]')).toHaveLength(7);
      // DOM order stays [prev, label, next] in RTL (CSS flex handles reversal)
      const headerButtons = cal.querySelectorAll('.mkt-calendar__header button');
      expect(headerButtons[0]!.getAttribute('aria-label')).toBe('Previous month');
      expect(headerButtons[2]!.getAttribute('aria-label')).toBe('Next month');
    }

    expect(calendars[2]!.querySelectorAll('.mkt-month-picker__month[tabindex="0"]')).toHaveLength(1);
    expect(calendars[3]!.querySelectorAll('.mkt-year-picker__year[tabindex="0"]')).toHaveLength(1);
  });

  it('handles RangeSlider dynamic ARIA bounds, min===max guard, FileInput hidden tab stop, Divider vertical a11y, and VirtualList list semantics', () => {
    mount(() => {
      const wrap = document.createElement('div');
      wrap.appendChild(RangeSlider({ min: 10, max: 10, defaultValue: [10, 10], disabled: true }));
      wrap.appendChild(RangeSlider({ min: 0, max: 100, defaultValue: [20, 80], minRange: 10 }));
      wrap.appendChild(FileInput({ label: 'Upload' }));
      wrap.appendChild(Divider({ orientation: 'vertical', color: 'red' }));
      wrap.appendChild(VirtualList({
        data: ['a', 'b', 'c'],
        itemSize: 30,
        size: 120,
        renderItem: (item) => { const s = document.createElement('span'); s.textContent = item; return s; },
      }));
      return wrap;
    });

    const sliders = container.querySelectorAll('.mkt-range-slider');
    const disabledLow = sliders[0]!.querySelector('.mkt-range-slider__thumb') as HTMLElement;
    expect(disabledLow.style.insetInlineStart).toBe('0%');
    expect(disabledLow.getAttribute('aria-disabled')).toBe('true');

    const [low, high] = sliders[1]!.querySelectorAll<HTMLElement>('.mkt-range-slider__thumb');
    expect(low!.getAttribute('aria-valuemax')).toBe('70');
    expect(high!.getAttribute('aria-valuemin')).toBe('30');

    const nativeFile = container.querySelector('.mkt-file-input__native') as HTMLInputElement;
    expect(nativeFile.tabIndex).toBe(-1);
    expect(nativeFile.getAttribute('aria-hidden')).toBe('true');

    const divider = container.querySelector('.mkt-divider') as HTMLElement;
    expect(divider.getAttribute('aria-orientation')).toBe('vertical');
    expect(divider.style.borderInlineStartColor).toBe('red');

    const listInner = container.querySelector('.mkt-virtual-list__inner') as HTMLElement;
    expect(listInner.getAttribute('role')).toBe('list');
    const firstItem = listInner.querySelector('[role="listitem"]') as HTMLElement;
    expect(firstItem?.getAttribute('aria-setsize')).toBe('3');
    expect(firstItem?.getAttribute('aria-posinset')).toBe('1');
  });
});

describe('Phase D consolidations & polish', () => {
  it('supports Grid minmax(0,1fr) + align and GridCol span/offset/order', () => {
    mount(() => Grid({
      columns: 12,
      align: 'center',
      children: [
        GridCol({ span: 4, offset: 2, order: 1, children: document.createTextNode('Col A') }),
        GridCol({ span: 'auto', children: document.createTextNode('Col B') }),
      ],
    }));
    const grid = container.querySelector('.mkt-grid') as HTMLElement;
    expect(grid.style.gridTemplateColumns).toBe('repeat(12, minmax(0, 1fr))');
    expect(grid.style.alignItems).toBe('center');
    const cols = grid.querySelectorAll<HTMLElement>('.mkt-grid__col');
    expect(cols).toHaveLength(2);
    expect(cols[0]!.style.gridColumn).toBe('3 / span 4');
    expect(cols[0]!.style.order).toBe('1');
    expect(cols[1]!.style.gridColumn).toBe('auto');
  });

  it('supports Space w and h props with aria-hidden', () => {
    mount(() => Space({ h: 'md', w: 24 }));
    const el = container.querySelector('.mkt-space') as HTMLElement;
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.style.height).toBe('var(--mkt-space-4)');
    expect(el.style.width).toBe('24px');
  });

  it('supports TextInput form props, section pointerEvents, and explicit aria-invalid', () => {
    const rightBtn = document.createElement('button');
    rightBtn.textContent = 'Clear';
    mount(() => TextInput({
      id: 'email-field',
      name: 'email',
      label: 'Email',
      readOnly: true,
      autoComplete: 'email',
      maxLength: 64,
      rightSection: rightBtn,
      rightSectionWidth: '48px',
      rightSectionPointerEvents: 'all',
      error: 'Invalid email',
    }));
    const input = container.querySelector('#email-field') as HTMLInputElement;
    expect(input.name).toBe('email');
    expect(input.readOnly).toBe(true);
    expect(input.autocomplete).toBe('email');
    expect(input.maxLength).toBe(64);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const rightSec = container.querySelector('.mkt-text-input__section--right') as HTMLElement;
    expect(rightSec.style.pointerEvents).toBe('all');
    expect(rightSec.style.width).toBe('48px');
  });

  it('unifies LoadingOverlay with Overlay props and unmounts Loader when hidden', () => {
    const [visible, setVisible] = signal(false);
    mount(() => LoadingOverlay({
      get visible() { return visible(); },
      blur: 4,
      opacity: 0.7,
      radius: 'md',
      zIndex: 50,
    }));
    const overlay = container.querySelector('.mkt-loading-overlay') as HTMLElement;
    const backdrop = overlay.querySelector('.mkt-loading-overlay__overlay') as HTMLElement;
    expect(overlay.hasAttribute('data-hidden')).toBe(true);
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
    expect(overlay.hasAttribute('aria-busy')).toBe(false);
    expect(overlay.querySelector('.mkt-loader')).toBeNull();
    expect(overlay.style.zIndex).toBe('50');
    expect(overlay.style.borderRadius).toBe('var(--mkt-radius-md)');
    expect(backdrop.style.backdropFilter).toBe('blur(4px)');
    expect(backdrop.style.opacity).toBe('0.7');

    setVisible(true);
    flushSync();
    expect(overlay.hasAttribute('data-hidden')).toBe(false);
    expect(overlay.getAttribute('aria-hidden')).toBe('false');
    expect(overlay.getAttribute('aria-busy')).toBe('true');
    expect(overlay.querySelector('.mkt-loader')).not.toBeNull();

    setVisible(false);
    flushSync();
    expect(overlay.hasAttribute('data-hidden')).toBe(true);
    expect(overlay.querySelector('.mkt-loader')).toBeNull();
  });
});

describe('Flex gap', () => {
  it('keeps the gap when rowGap or columnGap is not set', () => {
    // In browsers `gap` sets both longhands. jsdom stores it on its own.
    const prototype = Object.getPrototypeOf(container.style) as CSSStyleDeclaration;
    vi.spyOn(prototype, 'gap', 'set').mockImplementation(
      function (this: CSSStyleDeclaration, value: string) {
        this.rowGap = value;
        this.columnGap = value;
      },
    );
    const [rowGap, setRowGap] = signal<string | undefined>(undefined);
    let el!: HTMLElement;
    dispose = render(() => (el = Flex({ gap: '4px', get rowGap() { return rowGap(); } })), container);
    expect([el.style.rowGap, el.style.columnGap]).toEqual(['4px', '4px']);
    setRowGap('9px');
    flushSync();
    expect([el.style.rowGap, el.style.columnGap]).toEqual(['9px', '4px']);
    setRowGap(undefined);
    flushSync();
    expect([el.style.rowGap, el.style.columnGap]).toEqual(['4px', '4px']);
  });
});
