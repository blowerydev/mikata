/**
 * @mikata/testing - testing utilities for Mikata components.
 *
 * Provides renderComponent(), renderContent(), cleanup(), fireEvent(),
 * waitFor(), waitForUpdate(), and accessible/DOM query helpers.
 */

import { flushSync } from '@mikata/reactivity';
import { render, _createComponent } from '@mikata/runtime';

export interface RoleQueryOptions {
  /** Match accessible name (string substring or RegExp). */
  name?: string | RegExp;
}

export interface WaitForOptions {
  /** Maximum milliseconds to wait before throwing the last error. Default: 1000. */
  timeout?: number;
  /** Polling interval in milliseconds. Default: 16. */
  interval?: number;
}

/**
 * Result of renderComponent() / renderContent() - provides query helpers and cleanup.
 */
export interface RenderResult {
  /** The container element the component was rendered into */
  container: HTMLElement;

  /** Dispose the component and clean up */
  dispose: () => void;

  /** Get element by CSS selector. Throws if not found. */
  get: (selector: string) => HTMLElement;

  /** Get element by CSS selector. Returns null if not found. */
  query: (selector: string) => HTMLElement | null;

  /** Get all elements matching a CSS selector */
  getAll: (selector: string) => HTMLElement[];

  /**
   * Find element by text content (partial match). Returns the first match in
   * document order, often an ancestor; pass `selector` to narrow it.
   */
  findByText: (text: string, selector?: string) => HTMLElement | null;

  /** Find all elements by text content (partial match) */
  findAllByText: (text: string, selector?: string) => HTMLElement[];

  /** Find element by ARIA role (explicit or implicit) and optional accessible name. Throws if not found. */
  getByRole: (role: string, options?: RoleQueryOptions) => HTMLElement;
  queryByRole: (role: string, options?: RoleQueryOptions) => HTMLElement | null;

  /** Find form control by its associated `<label>` text or `aria-label`. Throws if not found. */
  getByLabelText: (label: string | RegExp) => HTMLElement;
  queryByLabelText: (label: string | RegExp) => HTMLElement | null;

  /** Find element by `data-testid` attribute. Throws if not found. */
  getByTestId: (id: string) => HTMLElement;
  queryByTestId: (id: string) => HTMLElement | null;

  /** Shortcut: container.textContent */
  text: () => string;

  /** Shortcut: container.innerHTML */
  html: () => string;
}

const activeCleanups = new Set<() => void>();

/**
 * Unmount every component rendered via `renderComponent()` or
 * `renderContent()` that hasn't been manually disposed yet. Safe to call in
 * `afterEach(cleanup)`.
 */
export function cleanup(): void {
  for (const fn of [...activeCleanups]) fn();
  activeCleanups.clear();
}

const IMPLICIT_ROLES: Record<string, (el: HTMLElement) => string | null> = {
  a: (el) => (el.hasAttribute('href') ? 'link' : null),
  button: () => 'button',
  h1: () => 'heading',
  h2: () => 'heading',
  h3: () => 'heading',
  h4: () => 'heading',
  h5: () => 'heading',
  h6: () => 'heading',
  img: () => 'img',
  input: (el) => {
    const type = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'button' || type === 'submit' || type === 'reset') return 'button';
    if (type === 'search') return 'searchbox';
    if (type === 'number') return 'spinbutton';
    return 'textbox';
  },
  li: () => 'listitem',
  main: () => 'main',
  nav: () => 'navigation',
  ol: () => 'list',
  option: () => 'option',
  select: () => 'combobox',
  table: () => 'table',
  textarea: () => 'textbox',
  ul: () => 'list',
};

function getRole(el: HTMLElement): string | null {
  const explicit = el.getAttribute('role');
  if (explicit) return explicit.trim().toLowerCase();
  return IMPLICIT_ROLES[el.tagName.toLowerCase()]?.(el) ?? null;
}

function getAccessibleName(el: HTMLElement, container: HTMLElement): string {
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel.trim();
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    return labelledBy
      .split(/\s+/)
      .map((id) => container.ownerDocument.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim();
  }
  if (el.id) {
    const label = container.querySelector(`label[for="${CSS.escape ? CSS.escape(el.id) : el.id}"]`);
    if (label) return (label.textContent ?? '').trim();
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel && el !== wrappingLabel) {
    return (wrappingLabel.textContent ?? '').trim();
  }
  return (el.getAttribute('alt') ?? el.textContent ?? '').trim();
}

function matchesText(actual: string, expected: string | RegExp): boolean {
  if (expected instanceof RegExp) return expected.test(actual);
  return actual.includes(expected);
}

function createRenderResult(container: HTMLElement, disposeRender: () => void): RenderResult {
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    activeCleanups.delete(dispose);
    disposeRender();
    container.remove();
  };
  activeCleanups.add(dispose);

  function get(selector: string): HTMLElement {
    const el = container.querySelector(selector) as HTMLElement | null;
    if (!el) {
      throw new Error(
        `[mikata/testing] get("${selector}") found no matching element.\n` +
        `Container HTML: ${container.innerHTML}`
      );
    }
    return el;
  }

  function query(selector: string): HTMLElement | null {
    return container.querySelector(selector) as HTMLElement | null;
  }

  function getAll(selector: string): HTMLElement[] {
    return Array.from(container.querySelectorAll(selector)) as HTMLElement[];
  }

  function findByText(text: string, selector: string = '*'): HTMLElement | null {
    const elements = Array.from(container.querySelectorAll(selector)) as HTMLElement[];
    return elements.find((el) => el.textContent?.includes(text)) ?? null;
  }

  function findAllByText(text: string, selector: string = '*'): HTMLElement[] {
    const elements = Array.from(container.querySelectorAll(selector)) as HTMLElement[];
    return elements.filter((el) => el.textContent?.includes(text));
  }

  function queryByRole(role: string, options?: RoleQueryOptions): HTMLElement | null {
    const target = role.toLowerCase();
    const elements = Array.from(container.querySelectorAll('*')) as HTMLElement[];
    return (
      elements.find((el) => {
        if (getRole(el) !== target) return false;
        if (options?.name !== undefined) {
          return matchesText(getAccessibleName(el, container), options.name);
        }
        return true;
      }) ?? null
    );
  }

  function getByRole(role: string, options?: RoleQueryOptions): HTMLElement {
    const el = queryByRole(role, options);
    if (!el) {
      throw new Error(
        `[mikata/testing] getByRole("${role}"${options?.name ? `, { name: ${String(options.name)} }` : ''}) found no matching element.\n` +
        `Container HTML: ${container.innerHTML}`
      );
    }
    return el;
  }

  function queryByLabelText(label: string | RegExp): HTMLElement | null {
    const labels = Array.from(container.querySelectorAll('label')) as HTMLLabelElement[];
    for (const lbl of labels) {
      if (!matchesText((lbl.textContent ?? '').trim(), label)) continue;
      const htmlFor = lbl.getAttribute('for');
      if (htmlFor) {
        const target = container.querySelector(`[id="${htmlFor}"]`) as HTMLElement | null;
        if (target) return target;
      }
      const nested = lbl.querySelector('input, textarea, select') as HTMLElement | null;
      if (nested) return nested;
    }
    const ariaEls = Array.from(container.querySelectorAll('[aria-label]')) as HTMLElement[];
    return ariaEls.find((el) => matchesText(el.getAttribute('aria-label') ?? '', label)) ?? null;
  }

  function getByLabelText(label: string | RegExp): HTMLElement {
    const el = queryByLabelText(label);
    if (!el) {
      throw new Error(
        `[mikata/testing] getByLabelText(${String(label)}) found no matching element.\n` +
        `Container HTML: ${container.innerHTML}`
      );
    }
    return el;
  }

  function queryByTestId(id: string): HTMLElement | null {
    return container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  }

  function getByTestId(id: string): HTMLElement {
    const el = queryByTestId(id);
    if (!el) {
      throw new Error(
        `[mikata/testing] getByTestId("${id}") found no matching element.\n` +
        `Container HTML: ${container.innerHTML}`
      );
    }
    return el;
  }

  return {
    container,
    dispose,
    get,
    query,
    getAll,
    findByText,
    findAllByText,
    getByRole,
    queryByRole,
    getByLabelText,
    queryByLabelText,
    getByTestId,
    queryByTestId,
    text: () => container.textContent ?? '',
    html: () => container.innerHTML,
  };
}

/**
 * Render a component into a container appended to `document.body`. Call
 * `dispose()` (or `cleanup()` in `afterEach`) to unmount and remove it.
 */
export function renderComponent<P extends Record<string, unknown>>(
  Comp: (props: P) => Node | null,
  props?: P
): RenderResult {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const dispose = render(
    () => _createComponent(Comp, (props ?? {}) as P),
    container
  );
  return createRenderResult(container, dispose);
}

/**
 * Render raw JSX/DOM content into a container for testing.
 */
export function renderContent(fn: () => Node): RenderResult {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const dispose = render(() => fn(), container);
  return createRenderResult(container, dispose);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyEventInit = any;

/**
 * Fire a DOM event on an element.
 *
 * Usage:
 *   fireEvent.click(button);
 *   fireEvent.input(input, { target: { value: 'hello' } });
 *   fireEvent(element, 'custom-event', { detail: 42 });
 */
export function fireEvent(
  element: Element,
  eventName: string,
  eventInit?: AnyEventInit
): void {
  const event = createEvent(eventName, eventInit);
  element.dispatchEvent(event);
}

function createEvent(
  eventName: string,
  init?: AnyEventInit
): Event {
  const bubbles = init?.bubbles ?? true;
  const cancelable = init?.cancelable ?? true;

  if (eventName.startsWith('mouse') || eventName === 'click' || eventName === 'dblclick' || eventName === 'contextmenu') {
    return new MouseEvent(eventName, { bubbles, cancelable, ...init });
  }
  if (eventName.startsWith('key')) {
    return new KeyboardEvent(eventName, { bubbles, cancelable, ...init });
  }
  // Browsers dispatch InputEvent for `input` and `beforeinput` only.
  // `change` is a plain Event - bundling it with InputEvent would let
  // tests pass against an event shape that can't actually occur in a
  // real page (and surfaces fake `inputType`/`data` properties).
  if (eventName === 'input' || eventName === 'beforeinput') {
    return new InputEvent(eventName, { bubbles, cancelable, ...init });
  }
  if (eventName.startsWith('focus') || eventName === 'blur') {
    return new FocusEvent(eventName, { bubbles, cancelable, ...init });
  }
  return new Event(eventName, { bubbles, cancelable, ...init });
}

// Convenience methods for common events
fireEvent.click = (element: Element, init?: MouseEventInit) =>
  fireEvent(element, 'click', init);

fireEvent.dblclick = (element: Element, init?: MouseEventInit) =>
  fireEvent(element, 'dblclick', init);

fireEvent.input = (element: Element, init?: { target?: { value?: string } }) => {
  if (init?.target?.value !== undefined) {
    (element as HTMLInputElement).value = init.target.value;
  }
  fireEvent(element, 'input', init);
};

fireEvent.change = (element: Element, init?: { target?: { value?: string; checked?: boolean } }) => {
  if (init?.target?.value !== undefined) {
    (element as HTMLInputElement).value = init.target.value;
  }
  if (init?.target?.checked !== undefined) {
    (element as HTMLInputElement).checked = init.target.checked;
  }
  fireEvent(element, 'change', init);
};

fireEvent.keyDown = (element: Element, init?: KeyboardEventInit) =>
  fireEvent(element, 'keydown', init);

fireEvent.keyUp = (element: Element, init?: KeyboardEventInit) =>
  fireEvent(element, 'keyup', init);

fireEvent.keyPress = (element: Element, init?: KeyboardEventInit) =>
  fireEvent(element, 'keypress', init);

// Real browsers move document.activeElement when an element gains focus,
// then dispatch the FocusEvent. Tests that call fireEvent.focus(input)
// expect to be able to assert document.activeElement === input
// afterwards - calling .focus() / .blur() does both steps in the right
// order. Element.focus() itself dispatches a FocusEvent, so we don't
// fire a second one here unless the element has no .focus() method.
fireEvent.focus = (element: Element, init?: FocusEventInit) => {
  const focusable = element as HTMLElement & { focus?: () => void };
  if (typeof focusable.focus === 'function') {
    focusable.focus();
  } else {
    fireEvent(element, 'focus', init);
  }
};

fireEvent.blur = (element: Element, init?: FocusEventInit) => {
  const focusable = element as HTMLElement & { blur?: () => void };
  if (typeof focusable.blur === 'function') {
    focusable.blur();
  } else {
    fireEvent(element, 'blur', init);
  }
};

fireEvent.submit = (element: Element, init?: EventInit) =>
  fireEvent(element, 'submit', init);

/**
 * Flush all pending reactive updates synchronously, then wait
 * one microtask for any async effects to settle.
 *
 * Usage:
 *   setCount(5);
 *   await waitForUpdate();
 *   expect(text()).toBe('5');
 */
export async function waitForUpdate(): Promise<void> {
  flushSync();
  await new Promise<void>(resolve => queueMicrotask(resolve));
}

/**
 * Repeatedly run `assertion` (flushing reactive updates each attempt) until it
 * succeeds or `timeout` ms elapse.
 */
export async function waitFor<T>(
  assertion: () => T | Promise<T>,
  options: WaitForOptions = {},
): Promise<T> {
  const timeout = options.timeout ?? 1000;
  const interval = options.interval ?? 16;
  const deadline = Date.now() + timeout;
  let lastError: unknown;

  while (true) {
    flushSync();
    try {
      return await assertion();
    } catch (err) {
      lastError = err;
      if (Date.now() >= deadline) throw lastError;
      await new Promise((r) => setTimeout(r, interval));
    }
  }
}

/**
 * Flush all pending reactive updates synchronously.
 * Use this when you don't need to await async effects.
 *
 * Usage:
 *   setCount(5);
 *   flush();
 *   expect(text()).toBe('5');
 */
export function flush(): void {
  flushSync();
}

// Re-export flushSync for convenience
export { flushSync } from '@mikata/reactivity';
