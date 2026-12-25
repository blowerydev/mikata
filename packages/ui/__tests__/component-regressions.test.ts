import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createScope, flushSync, signal } from '@mikata/reactivity';
import { _createComponent, hydrate, render } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { Calendar } from '../src/components/Calendar';
import { CopyButton } from '../src/components/CopyButton';
import { DatePicker } from '../src/components/DatePicker';
import { FileButton } from '../src/components/FileButton';
import { Rating } from '../src/components/Rating';
import { RingProgress } from '../src/components/RingProgress';
import { TimeInput } from '../src/components/TimeInput';
import { ThemeProvider, createTheme, useDirection } from '../src/theme';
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
