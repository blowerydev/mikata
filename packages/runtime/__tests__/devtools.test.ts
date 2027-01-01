/**
 * Tests for the devtools overlay and component tracking.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from '../src/render';
import { _createComponent } from '../src/component';
import { installDevTools, parseStackFrames } from '../src/devtools';
import { openSource } from '../src/devtools/stack';
import { show } from '../src/control-flow';
import { countComponents, getComponentTree } from '../src/devtools/component-tree';
import { createScope, signal, flushSync, _resetDebugRegistry } from '@mikata/reactivity';

// @ts-expect-error - define __DEV__ for tests
globalThis.__DEV__ = true;

/** The panel is in a shadow root. */
const panel = () => document.getElementById('__mikata-devtools__')?.shadowRoot ?? null;

describe('DevTools', () => {
  let container: HTMLElement;

  beforeEach(() => {
    _resetDebugRegistry();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    // Clean up overlay
    const overlay = document.getElementById('__mikata-devtools__');
    if (overlay) overlay.remove();
    delete (window as any).__MIKATA_DEVTOOLS__;
  });

  it('installs window.__MIKATA_DEVTOOLS__', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools({ overlay: false });
    expect((window as any).__MIKATA_DEVTOOLS__).toBeDefined();
    expect(typeof (window as any).__MIKATA_DEVTOOLS__.graph).toBe('function');
    expect(typeof (window as any).__MIKATA_DEVTOOLS__.stats).toBe('function');
    expect(typeof (window as any).__MIKATA_DEVTOOLS__.inspect).toBe('function');
    expect(typeof (window as any).__MIKATA_DEVTOOLS__.why).toBe('function');
    expect(typeof (window as any).__MIKATA_DEVTOOLS__.subscribers).toBe('function');
    expect(typeof (window as any).__MIKATA_DEVTOOLS__.components).toBe('function');
    consoleSpy.mockRestore();
  });

  it('graph() returns reactive node snapshots', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools({ overlay: false });

    const [count, setCount] = signal(0, 'test-count');
    const devtools = (window as any).__MIKATA_DEVTOOLS__;

    const graph = devtools.graph();
    expect(graph.signals.length).toBeGreaterThanOrEqual(1);

    const testSignal = graph.signals.find((s: any) => s.label === 'test-count');
    expect(testSignal).toBeDefined();
    expect(testSignal.value).toBe(0);

    consoleSpy.mockRestore();
  });

  it('stats() returns counts', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools({ overlay: false });

    signal(1, 'a');
    signal(2, 'b');

    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    const stats = devtools.stats();
    expect(stats.signals).toBeGreaterThanOrEqual(2);

    consoleSpy.mockRestore();
  });

  it('components() tracks mounted components', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools({ overlay: false });

    function TestComponent() {
      const el = document.createElement('div');
      el.textContent = 'hello';
      return el;
    }

    const node = _createComponent(TestComponent as any, {});
    container.appendChild(node);

    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    const components = devtools.components();
    expect(components.length).toBeGreaterThanOrEqual(1);

    const testComp = components.find((c: any) => c.name === 'TestComponent');
    expect(testComp).toBeDefined();

    consoleSpy.mockRestore();
  });

  it('show() renders the overlay in the DOM', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools();

    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    devtools.show();

    const overlay = panel();
    expect(overlay).toBeTruthy();
    expect(overlay!.textContent).toContain('Mikata DevTools');
    expect(overlay!.textContent).toContain('Signals');
    expect(overlay!.textContent).toContain('Effects');

    devtools.hide();
    expect(document.getElementById('__mikata-devtools__')).toBeNull();

    consoleSpy.mockRestore();
  });

  it('toggle() shows and hides', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools();

    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    devtools.toggle();
    expect(document.getElementById('__mikata-devtools__')).toBeTruthy();

    devtools.toggle();
    expect(document.getElementById('__mikata-devtools__')).toBeNull();

    consoleSpy.mockRestore();
  });

  it('overlay displays stats', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools();

    signal(10, 'counter');
    signal('hello', 'message');

    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    devtools.show();

    const overlay = panel();
    // The overview tab should show signal counts
    expect(overlay!.textContent).toContain('Signals');

    devtools.hide();
    consoleSpy.mockRestore();
  });

  it('search() finds nodes by label', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools({ overlay: false });

    signal(0, 'user-count');
    signal('', 'user-name');
    signal(0, 'cart-total');

    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    const results = devtools.search('user');
    expect(results.length).toBe(2);

    consoleSpy.mockRestore();
  });

  it('parseStackFrames extracts file/line/col from common formats', () => {
    const chromeStack = [
      '    at createSignal (http://localhost:5173/src/signal.ts:12:7)',
      '    at App (http://localhost:5173/src/App.tsx:42:19)',
      '    at <anonymous>',
    ].join('\n');
    const chromeFrames = parseStackFrames(chromeStack);
    expect(chromeFrames).toHaveLength(3);
    expect(chromeFrames[0]).toMatchObject({
      file: 'http://localhost:5173/src/signal.ts',
      line: 12,
      column: 7,
    });
    expect(chromeFrames[1]).toMatchObject({
      file: 'http://localhost:5173/src/App.tsx',
      line: 42,
      column: 19,
    });
    expect(chromeFrames[2].file).toBeNull();

    const firefoxStack = 'makeSignal@http://localhost:5173/src/signal.ts:12:7';
    const ffFrames = parseStackFrames(firefoxStack);
    expect(ffFrames[0]).toMatchObject({
      file: 'http://localhost:5173/src/signal.ts',
      line: 12,
      column: 7,
    });
  });

  it('renders clickable frames for the created stack in the overlay', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools();

    signal(42, 'frame-test-signal');

    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    devtools.show();

    const overlay = panel()!;
    // Switch to signals tab
    const signalsTab = overlay.querySelector<HTMLElement>('.__mdt-tab[data-tab="signals"]');
    signalsTab!.click();

    // Expand our signal
    const rows = overlay.querySelectorAll<HTMLElement>('.__mdt-node');
    const target = Array.from(rows).find((r) =>
      r.textContent?.includes('frame-test-signal')
    );
    expect(target).toBeDefined();
    target!.click();

    // After expansion, the detail should contain at least one clickable frame.
    const frames = overlay.querySelectorAll<HTMLElement>('.__mdt-frame[data-frame]');
    expect(frames.length).toBeGreaterThan(0);
    const first = frames[0];
    expect(first.getAttribute('title')).toMatch(/:\d+:\d+$/);

    devtools.hide();
    consoleSpy.mockRestore();
  });

  it('keeps showing what the user does while paused, and stops the timer', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.useFakeTimers();
    installDevTools();
    signal(1, 'paused-signal');
    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    devtools.show();
    const overlay = panel()!;
    const body = overlay.querySelector<HTMLElement>('#__mdt-body')!;
    const pause = overlay.querySelector<HTMLElement>('#__mdt-pause')!;
    const search = overlay.querySelector<HTMLInputElement>('#__mdt-search')!;
    const row = () => body.querySelector<HTMLElement>('.__mdt-node')!;

    try {
      overlay.querySelector<HTMLElement>('[data-tab="overview"]')!.click();
      pause.click();
      overlay.querySelector<HTMLElement>('[data-tab="signals"]')!.click();
      expect(body.textContent).toContain('paused-signal');
      row().click();
      expect(body.querySelector('.__mdt-node-detail')).toBeTruthy();
      search.value = 'no such label';
      search.dispatchEvent(new Event('input'));
      expect(row()).toBeNull();
      search.value = '';
      search.dispatchEvent(new Event('input'));

      const before = row();
      vi.advanceTimersByTime(2000);
      expect(row()).toBe(before);

      pause.click();
      expect(row()).not.toBe(before);
    } finally {
      devtools.hide();
      vi.useRealTimers();
      consoleSpy.mockRestore();
    }
  });

  it('keeps the rows while a button is down, so the click reaches them', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.useFakeTimers();
    installDevTools();
    signal(1, 'pressed-signal');
    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    devtools.show();
    const overlay = panel()!;
    overlay.querySelector<HTMLElement>('[data-tab="signals"]')!.click();
    const row = () => overlay.querySelector<HTMLElement>('#__mdt-body .__mdt-node')!;

    try {
      const pressed = row();
      pressed.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      vi.advanceTimersByTime(2000);
      expect(row()).toBe(pressed);

      document.dispatchEvent(new Event('pointerup'));
      vi.advanceTimersByTime(500);
      expect(row()).not.toBe(pressed);
    } finally {
      devtools.hide();
      vi.useRealTimers();
      consoleSpy.mockRestore();
    }
  });

  it('keeps typing in the filter from the shortcuts of the app', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools();
    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    devtools.show();
    const search = panel()!.querySelector<HTMLInputElement>('#__mdt-search')!;
    const seen: string[] = [];
    const onKey = (e: KeyboardEvent) => seen.push(e.key);
    document.addEventListener('keydown', onKey);
    const press = (init: KeyboardEventInit) =>
      search.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, ...init }));

    press({ key: '/' });
    press({ key: 'k', ctrlKey: true });
    expect(seen).toEqual(['k']);

    document.removeEventListener('keydown', onKey);
    devtools.hide();
    consoleSpy.mockRestore();
  });

  it('highlights and picks a component, and stops picking when it closes', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools();
    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    const el = document.createElement('button');
    el.getBoundingClientRect = () => new DOMRect(1, 2, 30, 40);
    const scope = createScope(() => {
      container.appendChild(_createComponent(function Picked() { return el; }, {}));
    });
    devtools.show();
    const pick = panel()!.querySelector<HTMLElement>('#__mdt-pick')!;
    const clicked = vi.fn();
    el.addEventListener('click', clicked);
    const highlight = () => panel()!.querySelector('#__mikata-highlight');

    pick.click();
    el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    expect(highlight()!.textContent).toBe('<Picked />');
    el.click();
    expect(clicked).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('[mikata:devtools] picked <Picked />', el);
    expect(highlight()).toBeNull();

    pick.click();
    devtools.hide();
    el.click();
    expect(clicked).toHaveBeenCalledTimes(1);

    scope.dispose();
    log.mockRestore();
  });

  it('asks the dev server for the source of a frame', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const frame = { raw: '', file: 'http://localhost:5173/src/App.tsx?t=1', line: 42, column: 19 };

    try {
      fetch.mockResolvedValue({ ok: true, status: 204 });
      await openSource(frame);
      const url = new URL(fetch.mock.calls[0][0], 'http://localhost');
      expect(url.pathname).toBe('/__mikata-open-source');
      expect(Object.fromEntries(url.searchParams)).toEqual({ url: frame.file, line: '42', column: '19' });
      expect(open).not.toHaveBeenCalled();

      // The app's HTML from a server without the endpoint.
      fetch.mockResolvedValue({ ok: true, status: 200 });
      await openSource(frame);
      expect(open).toHaveBeenCalledWith(frame.file, '_blank', 'noopener');
    } finally {
      vi.unstubAllGlobals();
      open.mockRestore();
      log.mockRestore();
    }
  });

  it('auto-installs on render() in dev mode', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const dispose = render(
      () => {
        const el = document.createElement('div');
        el.textContent = 'app';
        return el;
      },
      container
    );

    expect((window as any).__MIKATA_DEVTOOLS__).toBeDefined();

    dispose();
    consoleSpy.mockRestore();
  });
});

describe('component tree', () => {
  it('nests components and forgets unmounted ones', () => {
    const before = countComponents();
    const text = (s: string) => document.createTextNode(s);
    const [on, setOn] = signal(true);
    function Leaf() { return text('leaf'); }
    function Parent() {
      const el = document.createElement('div');
      el.appendChild(show(on, () => _createComponent(Leaf, {}), () => text('off')));
      return el;
    }
    const host = document.createElement('div');
    const dispose = render(() => _createComponent(Parent, {}), host);
    const parent = () => getComponentTree().find((c) => c.name === 'Parent')!;
    expect(countComponents() - before).toBe(2);
    expect(parent().children.map((c) => c.name)).toEqual(['Leaf']);
    expect(getComponentTree().some((c) => c.name === 'Leaf')).toBe(false);

    setOn(false);
    flushSync();
    expect(parent().children).toEqual([]);

    dispose();
    expect(countComponents()).toBe(before);
  });

  it('dims components outside the DOM and reuses row numbers', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    installDevTools({ overlay: true });
    const devtools = (window as any).__MIKATA_DEVTOOLS__;
    const scope = createScope(() => {
      _createComponent(function Detached() { return document.createElement('div'); }, {});
    });
    devtools.show();
    const overlay = panel()!;
    const tab = overlay.querySelector<HTMLElement>('[data-tab="components"]')!;
    const rows = () => [...overlay.querySelectorAll<HTMLElement>('.__mdt-tree-node')];
    tab.click();
    const first = rows().map((r) => r.dataset.ref);
    tab.click();
    expect(rows().map((r) => r.dataset.ref)).toEqual(first);
    const detached = rows().find((r) => r.textContent!.includes('Detached'))!;
    expect(detached.style.opacity).toBe('0.4');
    scope.dispose();
    devtools.hide();
    vi.restoreAllMocks();
  });
});
