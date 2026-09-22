import { describe, it, expect, beforeEach } from 'vitest';
import * as reactivity from '@mikata/reactivity';
import { createScope, flushSync } from '@mikata/reactivity';
import { VirtualList, createVirtualizer } from '../src/components/VirtualList';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('createVirtualizer', () => {
  function makeScrollHost(size = 200): HTMLElement {
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientHeight', { value: size, configurable: true });
    Object.defineProperty(el, 'clientWidth', { value: size, configurable: true });
    Object.defineProperty(el, 'scrollTop', { value: 0, writable: true, configurable: true });
    Object.defineProperty(el, 'scrollLeft', { value: 0, writable: true, configurable: true });
    document.body.appendChild(el);
    return el;
  }

  it('computes total size for fixed items', () => {
    createScope(() => {
      const host = makeScrollHost();
      const v = createVirtualizer({
        count: 1000,
        itemSize: 40,
        scrollElement: host,
      });
      flushSync();
      expect(v.totalSize()).toBe(40000);
    });
  });

  it('only virtualizes items within view + overscan', () => {
    createScope(() => {
      const host = makeScrollHost(200);
      const v = createVirtualizer({
        count: 1000,
        itemSize: 40,
        overscan: 2,
        scrollElement: host,
      });
      flushSync();
      const items = v.virtualItems();
      // viewport 200 / item 40 = 5 visible, +overscan on each side = up to 9.
      expect(items.length).toBeLessThanOrEqual(12);
      expect(items[0].index).toBe(0);
    });
  });

  it('supports variable-size items via callback', () => {
    createScope(() => {
      const host = makeScrollHost(200);
      const v = createVirtualizer({
        count: 10,
        itemSize: (i) => 20 + i * 10,
        scrollElement: host,
      });
      flushSync();
      // Sum 20+30+40+...+110 = 650
      expect(v.totalSize()).toBe(650);
    });
  });
});

describe('VirtualList', () => {
  it('renders a subset of items', () => {
    createScope(() => {
      const data = Array.from({ length: 1000 }, (_, i) => `Item ${i}`);
      const el = VirtualList({
        data,
        itemSize: 30,
        size: 150,
        renderItem: (item) => {
          const div = document.createElement('div');
          div.textContent = item;
          return div;
        },
      });
      Object.defineProperty(el, 'clientHeight', { value: 150, configurable: true });
      document.body.appendChild(el);
      flushSync();
      const inner = el.querySelector('.mkt-virtual-list__inner') as HTMLElement;
      expect(inner.style.height).toBe('30000px');
      const rendered = el.querySelectorAll('.mkt-virtual-list__item');
      expect(rendered.length).toBeGreaterThan(0);
      expect(rendered.length).toBeLessThan(1000);
    });
  });
});

describe('VirtualList performance invariants', () => {
  function makeHost(size: number): HTMLElement {
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientHeight', { value: size, configurable: true });
    Object.defineProperty(el, 'clientWidth', { value: size, configurable: true });
    Object.defineProperty(el, 'scrollTop', { value: 0, writable: true, configurable: true });
    document.body.appendChild(el);
    return el;
  }

  it('matches the variable-size path for fixed-size items', () => {
    createScope(() => {
      const fixedHost = makeHost(300);
      const variableHost = makeHost(300);
      const fixed = createVirtualizer({ count: 500, itemSize: 37, overscan: 4, scrollElement: fixedHost });
      const variable = createVirtualizer({ count: 500, itemSize: () => 37, overscan: 4, scrollElement: variableHost });
      for (const scroll of [0, 1, 36, 37, 38, 500, 9999, 18000, 18500, 50000]) {
        fixedHost.scrollTop = scroll;
        variableHost.scrollTop = scroll;
        fixed.measure();
        variable.measure();
        flushSync();
        expect(fixed.virtualItems(), `scroll ${scroll}`).toEqual(variable.virtualItems());
        expect(fixed.totalSize()).toBe(variable.totalSize());
      }
    });
  });

  it('does not republish the range when scrolling within it', () => {
    createScope(() => {
      const host = makeHost(200);
      const v = createVirtualizer({ count: 1000, itemSize: 40, scrollElement: host });
      host.scrollTop = 10;
      v.measure();
      flushSync();
      const before = v.virtualItems();
      // 10px -> 20px keeps the same first and last index.
      host.scrollTop = 20;
      v.measure();
      flushSync();
      expect(v.virtualItems()).toBe(before);
    });
  });

  it('disposes a row\'s reactive state when it scrolls out', () => {
    const { signal } = reactivity;
    const [label, setLabel] = signal('a');
    let liveRows = 0;
    let rowRuns = 0;
    let el!: HTMLElement;
    const scope = createScope(() => {
      el = VirtualList({
        data: Array.from({ length: 1000 }, (_, i) => i),
        itemSize: 30,
        size: 150,
        overscan: 0,
        renderItem: (item) => {
          const div = document.createElement('div');
          liveRows++;
          // A reactive read during setup must not subscribe the list.
          label();
          const { renderEffect, onCleanup } = reactivity;
          renderEffect(() => {
            rowRuns++;
            div.textContent = `${label()} ${item}`;
          });
          onCleanup(() => liveRows--);
          return div;
        },
      });
    });
    Object.defineProperty(el, 'clientHeight', { value: 150, configurable: true });
    document.body.appendChild(el);

    for (let i = 1; i <= 50; i++) {
      el.scrollTop = i * 300;
      el.dispatchEvent(new Event('scroll'));
      flushSync();
    }
    const rendered = el.querySelectorAll('.mkt-virtual-list__item').length;
    expect(liveRows).toBe(rendered);

    rowRuns = 0;
    setLabel('b');
    flushSync();
    // Only the mounted rows' bindings re-run; the list itself does not.
    expect(rowRuns).toBe(rendered);

    scope.dispose();
    expect(liveRows).toBe(0);
  });
});
