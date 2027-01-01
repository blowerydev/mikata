/** Objects that only work with their own methods can be kept in `reactive()` and `createStore()`. */
import { describe, expect, it, vi } from 'vitest';
import { flushSync, isReactive, reactive, renderEffect } from '@mikata/reactivity';
import { createStore } from '@mikata/store';

class Secret {
  #value = 1;
  get value() { return this.#value; }
}

const builtIns: [string, () => object, (value: any) => unknown, unknown][] = [
  ['Date', () => new Date(5), (v: Date) => v.getTime(), 5],
  ['Map', () => new Map([['a', 1]]), (v: Map<string, number>) => v.get('a'), 1],
  ['Set', () => new Set([1]), (v: Set<number>) => v.has(1), true],
  ['WeakMap', () => new WeakMap(), (v: WeakMap<object, unknown>) => v.has({}), false],
  ['RegExp', () => /a/, (v: RegExp) => v.test('a'), true],
  ['typed array', () => new Uint8Array([3, 4]), (v: Uint8Array) => v.length, 2],
  ['ArrayBuffer', () => new ArrayBuffer(8), (v: ArrayBuffer) => v.byteLength, 8],
  ['Promise', () => Promise.resolve(1), (v: Promise<number>) => typeof v.then(() => {}), 'object'],
  ['URL', () => new URL('http://a.test/b'), (v: URL) => v.pathname, '/b'],
  ['File', () => new File(['abc'], 'a.txt'), (v: File) => v.size, 3],
  ['element', () => document.createElement('p'), (v: HTMLElement) => v.cloneNode().nodeName, 'P'],
  ['class with private fields', () => new Secret(), (v: Secret) => v.value, 1],
];

describe.each(builtIns)('%s', (name, create, use, expected) => {
  it('works in reactive()', () => {
    const value = create();
    const state = reactive({ value, list: [value], deep: { value } });
    expect(use(state.value)).toBe(expected);
    expect(use(state.list[0])).toBe(expected);
    expect(use(state.deep.value)).toBe(expected);
    expect(state.value).toBe(value);
  });

  it('works in createStore()', () => {
    const [state, setState] = createStore({ value: create(), deep: { value: create() } });
    expect(use(state.value)).toBe(expected);
    expect(use(state.deep.value)).toBe(expected);
    setState((draft) => { expect(use(draft.deep.value)).toBe(expected); });
  });

  it('updates what shows it when it is replaced', () => {
    const state = reactive<{ value: object }>({ value: create() });
    const seen: unknown[] = [];
    const dispose = renderEffect(() => { seen.push(state.value); });
    const next = create();
    state.value = next;
    flushSync();
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBe(next);
    dispose();
  });

  it.skipIf(name === 'class with private fields')('is returned as it is by reactive() itself, with a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const value = create();
    expect(use(reactive(value))).toBe(expected);
    expect(isReactive(reactive(value))).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

it('still tracks plain objects, those without a prototype and arrays', () => {
  const bare = Object.assign(Object.create(null) as { a: number }, { a: 1 });
  const state = reactive({ plain: { a: 1 }, bare, list: [{ a: 1 }] });
  for (const part of [state.plain, state.bare, state.list[0]!]) {
    expect(isReactive(part)).toBe(true);
    let seen = 0;
    const dispose = renderEffect(() => { seen = part.a; });
    part.a = 2;
    flushSync();
    expect(seen).toBe(2);
    dispose();
  }
});

it('tracks an instance of a class that is passed in itself', () => {
  class Counter { count = 0; add() { this.count++; } }
  const counter = reactive(new Counter());
  let seen = -1;
  const dispose = renderEffect(() => { seen = counter.count; });
  counter.add();
  flushSync();
  expect(seen).toBe(1);
  dispose();
});
