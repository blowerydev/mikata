/**
 * renderRoute no longer holds a process-wide lock across actions and
 * loaders: two requests' loaders must be able to run at the same time.
 */
import { describe, it, expect } from 'vitest';
import { _template, _insert } from '@mikata/runtime';
import { renderRoute } from '../src/server';
import { useLoaderData } from '../src/loader';

function deferred<T = void>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function page() {
  const data = useLoaderData();
  const root = _template('<p><!></p>').cloneNode(true) as any;
  _insert(root, () => String((data as any)()), root.childNodes[0]);
  return root;
}

describe('renderRoute concurrency', () => {
  it('runs loaders of overlapping requests concurrently', async () => {
    const slowStarted = deferred();
    const releaseSlow = deferred();
    const routes = [
      {
        path: '/slow',
        lazy: async () => ({
          default: page,
          load: async () => {
            slowStarted.resolve();
            await releaseSlow.promise;
            return 'slow';
          },
        }),
      },
      {
        path: '/fast',
        lazy: async () => ({
          default: page,
          load: async () => 'fast',
        }),
      },
    ];

    const slow = renderRoute(routes, { url: '/slow' });
    await slowStarted.promise;

    // Before the fix this awaited the slow request's lock and timed out.
    const fast = await Promise.race([
      renderRoute(routes, { url: '/fast' }),
      new Promise<null>((r) => setTimeout(() => r(null), 1000)),
    ]);
    expect(fast).not.toBeNull();
    expect(fast!.html).toBe('<p>fast</p>');

    releaseSlow.resolve();
    expect((await slow).html).toBe('<p>slow</p>');
    expect(globalThis.document).toBeDefined();
  });

  it('keeps the DOM shim alive until the last overlapping request finishes', async () => {
    const hadDocumentBefore = 'document' in globalThis;
    const release = deferred();
    const routes = [
      {
        path: '/a',
        lazy: async () => ({
          default: page,
          load: async () => {
            await release.promise;
            return 'a';
          },
        }),
      },
      { path: '/b', lazy: async () => ({ default: page, load: async () => 'b' }) },
    ];
    const a = renderRoute(routes, { url: '/a' });
    const b = await renderRoute(routes, { url: '/b' });
    expect(b.html).toBe('<p>b</p>');
    release.resolve();
    expect((await a).html).toBe('<p>a</p>');
    expect('document' in globalThis).toBe(hadDocumentBefore);
  });
});
