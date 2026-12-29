/**
 * Tests for the core router (createRouter, navigation, signal state).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createScope, flushSync } from '@mikata/reactivity';
import { createRouter } from '../src/router';
import { provideRouter } from '../src/outlet';
import { useMatch } from '../src/hooks';
import { createTestRouter } from '../src/testing';
import { searchParam } from '../src/search-params';
import type { Router, MatchedRoute } from '../src/types';

// @ts-expect-error - define __DEV__ for tests
globalThis.__DEV__ = true;

describe('createRouter()', () => {
  let router: Router;

  function makeRouter(initialPath = '/') {
    return createRouter({
      routes: [
        { path: '/', component: () => document.createElement('div') },
        {
          path: '/users',
          component: () => document.createElement('div'),
          children: [
            { path: '/', component: () => document.createElement('div') },
            {
              path: '/:id',
              component: () => document.createElement('div'),
              search: {
                tab: searchParam.string('profile'),
              },
            },
          ],
        },
        { path: '/about', component: () => document.createElement('div') },
      ],
      history: 'memory',
    });
  }

  afterEach(() => {
    router?.dispose();
  });

  it('initializes with the current location', () => {
    router = makeRouter();
    expect(router.path()).toBe('/');
    expect(router.params()).toEqual({});
  });

  it('navigates to a path', async () => {
    router = makeRouter();
    await router.navigate('/about');
    expect(router.path()).toBe('/about');
  });

  it('navigates to a path with params', async () => {
    router = makeRouter();
    await router.navigate('/users/42');
    expect(router.path()).toBe('/users/42');
    expect(router.params()).toEqual({ id: '42' });
  });

  it('navigates with structured target', async () => {
    router = makeRouter();
    await router.navigate({ path: '/users/:id', params: { id: 99 } });
    expect(router.path()).toBe('/users/99');
    expect(router.params()).toEqual({ id: '99' });
  });

  it('parses search params from schema', async () => {
    router = makeRouter();
    await router.navigate('/users/42?tab=settings');
    expect(router.searchParams()).toEqual({ tab: 'settings' });
  });

  it('uses default search params when missing', async () => {
    router = makeRouter();
    await router.navigate('/users/42');
    expect(router.searchParams()).toEqual({ tab: 'profile' });
  });

  it('updates search params via setSearchParams', async () => {
    router = makeRouter();
    await router.navigate('/users/42');
    expect(router.searchParams()).toEqual({ tab: 'profile' });

    router.setSearchParams({ tab: 'settings' });
    expect(router.searchParams()).toEqual({ tab: 'settings' });
  });

  it('sets isNavigating during navigation', async () => {
    router = makeRouter();
    expect(router.isNavigating()).toBe(false);

    const promise = router.navigate('/about');
    await promise;
    expect(router.isNavigating()).toBe(false);
  });

  it('navigates back and forward', async () => {
    router = makeRouter();
    await router.navigate('/about');
    await router.navigate('/users/42');
    expect(router.path()).toBe('/users/42');

    router.back();
    // Memory history updates synchronously
    expect(router.path()).toBe('/about');

    router.forward();
    expect(router.path()).toBe('/users/42');
  });

  it('handles 404 (unmatched) paths', async () => {
    router = makeRouter();
    await router.navigate('/nonexistent');
    expect(router.path()).toBe('/nonexistent');
    expect(router.route().matches.length).toBe(0);
  });

  it('runs global beforeNavigate guard', async () => {
    const guard = vi.fn(() => true as const);
    router = createRouter({
      routes: [
        { path: '/', component: () => document.createElement('div') },
        { path: '/about', component: () => document.createElement('div') },
      ],
      history: 'memory',
      beforeNavigate: guard,
    });

    await router.navigate('/about');
    expect(guard).toHaveBeenCalled();
    expect(router.path()).toBe('/about');
  });

  it('blocks navigation when guard returns false', async () => {
    router = createRouter({
      routes: [
        { path: '/', component: () => document.createElement('div') },
        { path: '/admin', component: () => document.createElement('div') },
      ],
      history: 'memory',
      beforeNavigate: () => false,
    });

    await router.navigate('/admin');
    expect(router.path()).toBe('/');
  });

  it('redirects when guard returns a path', async () => {
    router = createRouter({
      routes: [
        { path: '/', component: () => document.createElement('div') },
        { path: '/login', component: () => document.createElement('div') },
        { path: '/admin', component: () => document.createElement('div') },
      ],
      history: 'memory',
      beforeNavigate: (to) => {
        if (to.path === '/admin') return '/login';
      },
    });

    await router.navigate('/admin');
    expect(router.path()).toBe('/login');
  });

  it('runs afterNavigate callback', async () => {
    const after = vi.fn();
    router = createRouter({
      routes: [
        { path: '/', component: () => document.createElement('div') },
        { path: '/about', component: () => document.createElement('div') },
      ],
      history: 'memory',
      afterNavigate: after,
    });

    await router.navigate('/about');
    expect(after).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/about' }),
      expect.objectContaining({ path: '/' })
    );
  });

  it('runs per-route guards', async () => {
    const adminGuard = vi.fn(() => false as const);
    router = createRouter({
      routes: [
        { path: '/', component: () => document.createElement('div') },
        {
          path: '/admin',
          component: () => document.createElement('div'),
          guard: adminGuard,
        },
      ],
      history: 'memory',
    });

    await router.navigate('/admin');
    expect(adminGuard).toHaveBeenCalled();
    expect(router.path()).toBe('/');
  });

  it('navigates with replace option', async () => {
    router = makeRouter();
    await router.navigate('/about');
    await router.navigate('/users/42', { replace: true });
    expect(router.path()).toBe('/users/42');

    router.back();
    // Should go back to /, not /about (because replace was used)
    expect(router.path()).toBe('/');
  });

  it('handles hash in navigation', async () => {
    router = makeRouter();
    await router.navigate('/about#section');
    expect(router.hash()).toBe('section');
  });

  it('merges route metadata', async () => {
    router = createRouter({
      routes: [
        {
          path: '/app',
          component: () => document.createElement('div'),
          meta: { layout: 'main' },
          children: [
            {
              path: '/settings',
              component: () => document.createElement('div'),
              meta: { title: 'Settings' },
            },
          ],
        },
      ],
      history: 'memory',
    });

    await router.navigate('/app/settings');
    expect(router.route().meta).toEqual({ layout: 'main', title: 'Settings' });
  });
});

describe('navigation ordering and back/forward guards', () => {
  const page = () => document.createElement('div');

  it('lets the most recent navigation win when an earlier guard resolves late', async () => {
    let releaseSlow!: () => void;
    const slow = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    const router = createRouter({
      routes: [
        { path: '/', component: page },
        { path: '/slow', component: page, guard: () => slow.then(() => true) },
        { path: '/fast', component: page },
      ],
      history: 'memory',
    });
    const first = router.navigate('/slow');
    await router.navigate('/fast');
    expect(router.path()).toBe('/fast');
    releaseSlow();
    await first;
    expect(router.path()).toBe('/fast');
    expect(router.isNavigating()).toBe(false);
    router.dispose();
  });

  it('runs guards on back() and reverts the move when one blocks', async () => {
    let dirty = false;
    const router = createRouter({
      routes: [
        { path: '/', component: page },
        { path: '/edit', component: page },
      ],
      history: 'memory',
      beforeNavigate: () => !dirty,
    });
    await router.navigate('/edit');
    dirty = true;
    router.back();
    await Promise.resolve();
    await Promise.resolve();
    expect(router.path()).toBe('/edit');
    // History moved back to /edit too, so a later back() still works.
    dirty = false;
    router.back();
    await vi.waitFor(() => expect(router.path()).toBe('/'));
    router.dispose();
  });

  it('applies back() immediately when there are no guards', async () => {
    const router = createRouter({
      routes: [
        { path: '/', component: page },
        { path: '/a', component: page },
      ],
      history: 'memory',
    });
    await router.navigate('/a');
    router.back();
    expect(router.path()).toBe('/');
    router.dispose();
  });

  it('substitutes params by whole segment name', async () => {
    const router = createRouter({
      routes: [{ path: '/', component: page }, { path: '/a/:idx/:id', component: page }],
      history: 'memory',
    });
    await router.navigate({ path: '/a/:idx/:id', params: { id: '5', idx: '9' } });
    expect(router.path()).toBe('/a/9/5');
    router.dispose();
  });
});

describe('browser history base', () => {
  it('only strips the base on a path-segment boundary', async () => {
    const { createBrowserHistory } = await import('../src/history');
    const original = window.location.pathname;
    window.history.replaceState(null, '', '/application');
    const history = createBrowserHistory('/app');
    try {
      expect(history.location.pathname).toBe('/application');
      history.push('/users');
      expect(history.location.pathname).toBe('/users');
      expect(window.location.pathname).toBe('/app/users');
    } finally {
      history.dispose();
      window.history.replaceState(null, '', original);
    }
  });
});

describe('useMatch', () => {
  function matches(pattern: string, url: string): boolean {
    const router = createTestRouter([{ path: '/', component: () => document.createElement('p') }], url);
    let result!: boolean;
    const root = createScope(() => {
      provideRouter(router);
      result = useMatch(pattern)();
    });
    root.dispose();
    return result;
  }

  it('matches whole leading segments', () => {
    expect(matches('/users', '/users')).toBe(true);
    expect(matches('/users', '/users/1')).toBe(true);
    expect(matches('/users', '/usersx')).toBe(false);
    expect(matches('/', '/users')).toBe(false);
  });

  it('matches :param and wildcard segments', () => {
    expect(matches('/users/:id', '/users/42')).toBe(true);
    expect(matches('/users/:id/posts', '/users/42/posts/1')).toBe(true);
    expect(matches('/users/:id', '/users')).toBe(false);
    expect(matches('/files/*', '/files/a/b')).toBe(true);
  });
});

describe('initial guards, navigate result, and push search params', () => {
  const page = () => document.createElement('div');

  it('runs guards on the initial route and redirects when requested', async () => {
    const router = createRouter({
      routes: [
        { path: '/login', component: page },
        { path: '/admin', component: page, guard: () => '/login' },
      ],
      history: createTestRouter([], '/admin') ? 'memory' : 'memory',
    });
    router.dispose();

    const { createMemoryHistory } = await import('../src/history');
    const guarded = createRouter({
      routes: [
        { path: '/login', component: page },
        { path: '/admin', component: page, guard: () => '/login' },
      ],
      history: createMemoryHistory('/admin'),
    });
    await guarded.whenReady();
    expect(guarded.path()).toBe('/login');
    guarded.dispose();
  });

  it('skips initial guards when runInitialGuards is false', async () => {
    const { createMemoryHistory } = await import('../src/history');
    const guard = vi.fn(() => '/login');
    const router = createRouter({
      routes: [
        { path: '/login', component: page },
        { path: '/admin', component: page, guard },
      ],
      history: createMemoryHistory('/admin'),
      runInitialGuards: false,
    });
    await router.whenReady();
    expect(guard).not.toHaveBeenCalled();
    expect(router.path()).toBe('/admin');
    router.dispose();
  });

  it('returns NavigationResult status from navigate()', async () => {
    const router = createRouter({
      routes: [
        { path: '/', component: page },
        { path: '/open', component: page },
        { path: '/blocked', component: page, guard: () => false },
        { path: '/old', component: page, guard: () => '/open' },
      ],
      history: 'memory',
    });

    expect(await router.navigate('/open')).toEqual({ status: 'committed' });
    expect(await router.navigate('/blocked')).toEqual({ status: 'blocked' });
    expect(await router.navigate('/old')).toEqual({ status: 'redirected' });
    router.dispose();
  });

  it('supports pushing history entries with setSearchParams(..., { replace: false })', async () => {
    const router = createRouter({
      routes: [
        {
          path: '/items',
          component: page,
          search: { page: searchParam.number(1) },
        },
      ],
      history: 'memory',
    });
    await router.navigate('/items');
    router.setSearchParams({ page: 2 }, { replace: false });
    expect(router.searchParams()).toEqual({ page: 2 });
    router.back();
    expect(router.searchParams()).toEqual({ page: 1 });
    router.dispose();
  });
});
