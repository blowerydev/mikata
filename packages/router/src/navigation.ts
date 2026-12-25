import { requestUrl } from './path';
import { signal } from '@mikata/reactivity';
import type { HistoryLocation, MatchedRoute, NormalizedRoute, RouterOptions } from './types';

/** In-flight imports are shared across hover, navigation and retry. A loaded
 * module is kept on its route; a failed import is dropped so a subsequent
 * visit can recover. */
export function createNavigation(prepare: RouterOptions['prepare'], base: string) {
  const imports = new WeakMap<NormalizedRoute, Promise<void>>();
  const [pending, setPending] = signal(false);
  const [error, setError] = signal<Error | null>(null);
  let active: AbortController | undefined;
  let lastScroll: (() => void) | undefined;
  let ready = Promise.resolve();

  function preload(route: NormalizedRoute): Promise<void> | undefined {
    if (!route.lazy || route.module) return;
    const existing = imports.get(route);
    if (existing) return existing;
    const work = route.lazy().then(mod => {
      if (typeof mod.default !== 'function') throw new Error('Route needs a default component');
      route.module = mod;
    }).finally(() => imports.delete(route));
    imports.set(route, work);
    return work;
  }

  function start(
    route: MatchedRoute,
    location: HistoryLocation,
    initial: boolean,
    scroll?: () => void,
  ) {
    lastScroll = scroll;
    active?.abort();
    const controller = active = new AbortController();
    const { signal } = controller;
    setError(null);

    function complete() {
      setPending(false);
      // The render lane and useMeta registrations run before scroll.
      if (scroll) queueMicrotask(() => { if (!signal.aborted) scroll(); });
    }

    function fail(reason: unknown) {
      if (signal.aborted) return;
      setError(reason instanceof Error ? reason : new Error(String(reason)));
      setPending(false);
      controller.abort();
      if (__DEV__) console.error('[mikata/router] Route preparation failed', reason);
    }

    const load = () => {
      if (!signal.aborted) return prepare?.({ route, location, signal, initial, requestUrl: requestUrl(base, location) });
    };
    try {
      const modules = route.matches.map(m => preload(m.route)).filter(Boolean);
      const task = modules.length ? Promise.all(modules).then(load) : load();
      if (!task) {
        ready = Promise.resolve();
        complete();
        return;
      }
      setPending(true);
      ready = new Promise<void>(resolve => {
        // Dynamic import and user promises can ignore cancellation.
        signal.addEventListener('abort', () => resolve(), { once: true });
        task.then(() => {
          if (!signal.aborted) complete();
        }, fail).then(resolve);
      });
    } catch (err) {
      fail(err);
      ready = Promise.resolve();
    }
  }

  return {
    pending, error, start, preload,
    retry(route: MatchedRoute, location: HistoryLocation) {
      if (error()) start(route, location, false, lastScroll);
    },
    whenReady: () => ready,
    dispose() {
      active?.abort();
      setPending(false);
    },
  };
}
