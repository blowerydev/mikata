/** `show()` with `reactive: true` keeps its branch and passes a signal of the value. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
afterEach(() => { for (const { dispose } of mounted.splice(0)) dispose(); });

interface User { name: string }

describe.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', (_name, mount) => {
  async function open(options: string, fallback = '() => <i>out</i>, ', first: User | null = { name: 'Ann' }) {
    const [user, setUser] = signal<User | null>(first);
    const render = vi.fn();
    const cleanup = vi.fn();
    const App = compileApp(
      `<main>{show(() => user(), (user) => { render(); onCleanup(cleanup); return <p><input />{user().name}</p>; }, ${fallback}${options})}<b>b</b></main>`,
      { ...runtime, onCleanup: (await import('@mikata/reactivity')).onCleanup, user, render, cleanup },
    );
    const page = await mount(App);
    mounted.push(page);
    render.mockClear();
    cleanup.mockClear();
    return { ...page, render, cleanup, set: (value: User | null) => { setUser(value); flushSync(); } };
  }

  it('keeps the branch and what was typed when the value changes', async () => {
    const { container, render, set } = await open('{ reactive: true }');
    const input = container.querySelector('input')!;
    input.value = 'typed';
    set({ name: 'Bo' });
    expect(container.textContent).toBe('Bob');
    expect(container.querySelector('input')).toBe(input);
    expect(input.value).toBe('typed');
    expect(render).not.toHaveBeenCalled();
  });

  it('removes the branch when there is no value, and builds it with the next', async () => {
    const { container, render, cleanup, set } = await open('{ reactive: true }');
    set(null);
    expect(container.textContent).toBe('outb');
    expect(cleanup).toHaveBeenCalledOnce();
    set({ name: 'Cy' });
    expect(container.textContent).toBe('Cyb');
    expect(render).toHaveBeenCalledOnce();
  });

  it('works without a fallback, and starting without a value', async () => {
    const { container, set } = await open('{ reactive: true }', '', null);
    expect(container.textContent).toBe('b');
    set({ name: 'Di' });
    set({ name: 'Ed' });
    expect(container.textContent).toBe('Edb');
  });

  it('follows the value with keepAlive too', async () => {
    const { container, render, set } = await open('{ reactive: true, keepAlive: true }');
    const p = container.querySelector('p')!;
    set(null);
    set({ name: 'Flo' });
    expect(container.querySelector('p')).toBe(p);
    expect(p.textContent).toBe('Flo');
    expect(render).not.toHaveBeenCalled();
  });
});
