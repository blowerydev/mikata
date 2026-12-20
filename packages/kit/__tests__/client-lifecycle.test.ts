import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory } from '@mikata/router';
import { _template } from '@mikata/runtime';
import { mount } from '../src/client';
import { createCollectMetaRegistry, useMeta } from '../src/head';
import { LOADER_DATA_GLOBAL, useLoaderData } from '../src/loader';

function gate() {
  let release!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  return { ready, release };
}

const page = () => _template('<p>page</p>').cloneNode(true);

describe('Kit navigation lifetime', () => {
  it('shares delayed imports and only loads the active parameters', async () => {
    const pending = gate();
    const load = vi.fn(({ params }) => params.id);
    const lazy = vi.fn(async () => {
      await pending.ready;
      return { default: page, load };
    });
    const root = document.createElement('div');
    const app = mount([
      { path: '/', component: page },
      { path: '/users/:id', lazy },
    ], root, { history: 'memory', scrollBehavior: false });
    try {
      await app.router.navigate('/users/1');
      await app.router.navigate('/users/2');
      expect(load).not.toHaveBeenCalled();
      pending.release();
      await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
      expect(load.mock.calls[0][0].params.id).toBe('2');
      expect(lazy).toHaveBeenCalledTimes(1);
      await app.router.navigate('/');
      await app.router.navigate('/users/2');
      await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    } finally {
      app.dispose();
    }
  });

  it('retries a rejected route import on the next visit', async () => {
    const load = vi.fn(() => 'ok');
    const component = vi.fn(() => {
      useLoaderData()();
      return page();
    });
    const lazy = vi.fn(async () => ({ default: component, load }))
      .mockRejectedValueOnce(new Error('chunk missed'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = mount([{ path: '/', component: page }, { path: '/retry', lazy }],
      document.createElement('div'), { history: 'memory', scrollBehavior: false });
    try {
      await app.router.navigate('/retry');
      await vi.waitFor(() => expect(error).toHaveBeenCalled());
      await app.router.navigate('/');
      await app.router.navigate('/retry');
      await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
      expect(lazy).toHaveBeenCalledTimes(2);
      await vi.waitFor(() => expect(component).toHaveBeenCalledTimes(1));
    } finally {
      app.dispose();
      error.mockRestore();
    }
  });

  it('skips the hydrated loader until a new URL needs it', async () => {
    const load = vi.fn(() => 'updated');
    const root = document.createElement('div');
    root.innerHTML = '<p>page</p>';
    vi.stubGlobal(LOADER_DATA_GLOBAL, { '/': { data: 'initial' } });
    const app = mount([{ path: '/', lazy: async () => ({ default: page, load }) }],
      root, { history: 'memory', scrollBehavior: false });
    try {
      await app.ready;
      expect(load).not.toHaveBeenCalled();
      await app.router.navigate('/?page=2');
      await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    } finally {
      app.dispose();
      vi.unstubAllGlobals();
    }
  });

  it.each(['import', 'defer'])('cannot attach after disposal during %s', async stage => {
    const pending = gate();
    const root = document.createElement('div');
    root.innerHTML = '<p>page</p>';
    const history = createMemoryHistory();
    const cleanup = vi.spyOn(history, 'dispose');
    const component = vi.fn(page);
    const load = vi.fn();
    const defer = vi.fn(() => pending.ready);
    const route = stage === 'import'
      ? { path: '/', lazy: async () => { await pending.ready; return { default: component, load }; } }
      : { path: '/', component };
    const app = mount([route], root, { history, defer: stage === 'defer' ? defer : undefined });
    if (stage === 'defer') await vi.waitFor(() => expect(defer).toHaveBeenCalled());
    app.dispose();
    root.textContent = 'new owner';
    pending.release();
    await app.ready;
    app.dispose();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(component).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(root.textContent).toBe('new owner');
  });

  it('claims SSR metadata, follows navigation and leaves template tags alone', async () => {
    const initial = { title: 'One', description: 'first' };
    const server = createCollectMetaRegistry();
    server.register(initial);
    const original = document.head.innerHTML;
    document.head.innerHTML = '<meta name="author" content="Ada">' + server.serialize();
    const title = document.head.querySelector('title');
    const root = document.createElement('div');
    root.innerHTML = '<p>page</p>';
    const app = mount([
      { path: '/', component: () => { useMeta(initial); return page(); } },
      { path: '/two', component: () => { useMeta({ title: 'Two', description: 'second' }); return page(); } },
    ], root, { history: 'memory', scrollBehavior: false });
    try {
      expect(document.head.querySelector('title')).toBe(title);
      expect(document.head.querySelectorAll('title')).toHaveLength(1);
      await app.router.navigate('/two');
      expect(document.title).toBe('Two');
      expect(document.head.querySelectorAll('title')).toHaveLength(1);
      expect(document.head.querySelectorAll('[name=description]')).toHaveLength(1);
      expect(document.head.querySelector('[name=description]')?.getAttribute('content')).toBe('second');
      app.dispose();
      expect(document.head.innerHTML).toBe('<meta name="author" content="Ada">');
    } finally {
      app.dispose();
      document.head.innerHTML = original;
    }
  });
});
