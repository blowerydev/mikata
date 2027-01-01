/** `onMount` in a `Suspense` runs once the children are in the page. */
import { afterEach, describe, expect, it } from 'vitest';
import { Suspense, _createComponent, hydrate, onMount, render, show } from '@mikata/runtime';
import { createQuery } from '@mikata/store';
import { flushSync, signal } from '@mikata/reactivity';
import { renderToString } from '@mikata/server';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  document.body.textContent = '';
});

const settled = async () => {
  await new Promise((r) => setTimeout(r));
  flushSync();
  await new Promise((r) => setTimeout(r));
};

function suspense(children: () => Node, fallback = () => document.createTextNode('wait') as Node): Node {
  return _createComponent(Suspense as never, { fallback, children } as never);
}

/** An input that notes whether it is in the page when it mounts, and waits for a query if `load` is given. */
function field(name: string, log: string[], load?: () => Promise<string>): () => Node {
  return () => _createComponent(() => {
    if (load) createQuery({ key: () => name, fn: load, suspend: true });
    const input = document.createElement('input');
    onMount(() => {
      input.focus();
      log.push(`${name} ${input.isConnected && document.activeElement === input ? 'focused' : 'detached'}`);
      return () => log.push(`${name} gone`);
    });
    return input;
  }, {});
}

function deferred(): { promise: Promise<string>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<string>((done) => { resolve = () => done('x'); });
  return { promise, resolve };
}

function mount(build: () => Node): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(build, container);
  return container;
}

describe('onMount', () => {
  it('waits for the children of a pending Suspense', async () => {
    const log: string[] = [];
    const query = deferred();
    mount(() => suspense(field('a', log, () => query.promise), field('fallback', log)));
    await settled();
    expect(log).toEqual(['fallback focused']);
    query.resolve();
    await settled();
    expect(log).toEqual(['fallback focused', 'fallback gone', 'a focused']);
    dispose!();
    expect(log.at(-1)).toBe('a gone');
  });

  it('does not wait in a Suspense that is ready, or for what is added later', async () => {
    const log: string[] = [];
    const [on, setOn] = signal(false);
    mount(() => suspense(() => {
      const main = document.createElement('main');
      main.append(field('a', log)(), show(on, field('b', log)));
      return main;
    }));
    await settled();
    expect(log).toEqual(['a focused']);
    setOn(true);
    await settled();
    expect(log).toEqual(['a focused', 'b focused']);
  });

  it.each([['the inner', 0], ['the outer', 1]])('waits for both when they are nested and %s is ready first', async (_, first) => {
    const log: string[] = [];
    const queries = [deferred(), deferred()];
    mount(() => suspense(() => {
      const main = document.createElement('main');
      main.append(
        field('outer', log, () => queries[1]!.promise)(),
        suspense(field('inner', log, () => queries[0]!.promise)),
      );
      return main;
    }));
    await settled();
    expect(log).toEqual([]);
    queries[first]!.resolve();
    await settled();
    expect(log).toEqual(first === 1 ? ['outer focused'] : []);
    queries[1 - first]!.resolve();
    await settled();
    expect([...log].sort()).toEqual(['inner focused', 'outer focused']);
  });

  it('never runs if the children go away first', async () => {
    const log: string[] = [];
    const query = deferred();
    const [on, setOn] = signal(true);
    mount(() => show(on, () => suspense(field('a', log, () => query.promise))));
    await settled();
    setOn(false);
    await settled();
    query.resolve();
    await settled();
    expect(log).toEqual([]);
  });

  it('waits after hydration too', async () => {
    const log: string[] = [];
    let load = () => Promise.resolve('x');
    const build = () => suspense(field('a', log, () => load()));
    const { html } = await renderToString(build);
    expect(html).toContain('<input');
    expect(log).toEqual([]);
    const query = deferred();
    load = () => query.promise;
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.append(container);
    dispose = hydrate(build, container);
    await settled();
    expect(log).toEqual([]);
    query.resolve();
    await settled();
    expect(log).toEqual(['a focused']);
  });
});
