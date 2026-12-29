import { expect, it, vi } from 'vitest';
import { createFetchHandler } from '../src/adapter-edge';
import { renderRoute } from '../src/server';
import { routeOutlet } from '@mikata/router';
import { mount } from '../src/client';
import { useLoaderData, type LoadContext } from '../src/loader';

it('runs a matched companion on SSR and client navigation, preserving cookies, query and base', async () => {
  const load = vi.fn(({ cookies, params, url }: LoadContext) => {
    cookies.set('seen', params.id!);
    return cookies.get('name') + ' ' + params.id + ' ' + url;
  });
  const serverPage = vi.fn(() => document.createTextNode(String(useLoaderData<typeof load>()())));
  const universal = vi.fn();
  const routes = [
    { path: '/user/:id', lazy: async () => ({ default: serverPage, load, serverOnly: true }) },
    { path: '/', lazy: async () => ({ default: serverPage, load: universal }) },
  ];
  const handle = createFetchHandler({
    template: '<!--ssr-outlet-->',
    serverEntry: { render: ctx => renderRoute(routes, { ...ctx, base: '/app' }) },
  });
  const make = (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set('cookie', 'name=Ada');
    return handle(new Request('https://example.test' + url, { ...init, headers }));
  };
  const html = await make('/app/user/1');
  expect(await html.text()).toContain('Ada 1 /app/user/1');
  expect(html.headers.get('vary')).toContain('x-mikata-loader');
  const headers = { 'x-mikata-loader': '1' };
  const miss = await make('/app/', { headers });
  expect(miss.status).toBe(404);
  expect(universal).not.toHaveBeenCalled();
  const root = document.createElement('div');
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const res = await make(url, init);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('set-cookie')).toContain('seen=2');
    return res;
  });
  vi.stubGlobal('fetch', fetcher);
  const app = mount([
    { path: '/', component: () => document.createTextNode('home') },
    { path: '/user/:id', lazy: async () => ({
      serverOnly: true, default: () => document.createTextNode(String(useLoaderData<typeof load>()())),
    }) },
  ], root, { history: 'memory', base: '/app/', scrollBehavior: false });
  try {
    await app.router.navigate('/user/2?q=abc#part');
    await app.router.whenReady();
    expect(app.router.navigationError()).toBeNull();
    expect(root.textContent).toBe('Ada 2 /app/user/2?q=abc');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(serverPage).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(2);
    await app.router.navigate('/');
    expect(fetcher.mock.calls[0]![1].signal?.aborted).toBe(true);
  } finally {
    app.dispose();
    vi.unstubAllGlobals();
  }
});

it('keeps both layout and index loader data distinct when they share a path', async () => {
  const layout = vi.fn(() => 'layout');
  const load = vi.fn(() => 'index');
  const tree = [{
    path: '/',
    lazy: async () => ({
      default: () => {
        const div = document.createElement('div');
        div.appendChild(document.createTextNode(String(useLoaderData()()) + ':'));
        div.appendChild(routeOutlet());
        return div;
      },
      load: layout,
    }),
    children: [{
      path: '/',
      lazy: async () => ({
        load,
        default: () => document.createTextNode(String(useLoaderData()())),
      }),
    }],
  }];
  const ssr = await renderRoute(tree, { url: '/' });
  expect(ssr.loaderData['0:/']).toEqual({ data: 'layout' });
  expect(ssr.loaderData['1:/']).toEqual({ data: 'index' });
  expect(ssr.html).toContain('layout:index');
  const root = document.createElement('div');
  const app = mount(tree, root, { history: 'memory', scrollBehavior: false });
  try {
    await app.ready;
    expect(root.textContent).toBe('layout:index');
    expect(layout).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    app.dispose();
  }
});
