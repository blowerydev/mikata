import { describe, it, expect } from 'vitest';
import { signal, computed } from '@mikata/reactivity';
import {
  _template,
  _insert,
  _delegate,
  _setProp,
  _createComponent,
  _createFragment,
  show,
  each,
} from '@mikata/runtime';
import { installShim } from '../src/dom-shim';
import { serializeNode } from '../src/serialize';
import { renderToStaticString, renderToString } from '../src/index';

// These tests drive the runtime helpers directly (mimicking what the JSX
// compiler emits) so we can assert against the SSR shim without wiring
// Babel into the test environment.

describe('renderToString', () => {
  it('serialises a single static element', async () => {
    const { html } = await renderToString(() => {
      // shim must be active inside this callback
      const tpl = _template('<div class="card">hi</div>');
      return tpl.cloneNode(true);
    });
    expect(html).toBe('<div class="card">hi</div>');
  });

  it('escapes string returns instead of treating them as trusted HTML', async () => {
    const { html } = await renderToString(() => '<img src=x onerror=alert(1)>');
    expect(html).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('serialises a component with a reactive text-bake', async () => {
    const { html } = await renderToString(() => {
      const [count] = signal(3);
      // Pattern the compiler emits for `<span>{count()}</span>`
      const tpl = _template('<span> </span>');
      const el = tpl.cloneNode(true) as any;
      el.firstChild.data = count() ?? '';
      return el;
    });
    expect(html).toBe('<span>3</span>');
  });

  it('serialises `show()` with the matching branch only', async () => {
    const { html } = await renderToString(() => {
      const [flag] = signal(true);
      const root = _template('<div></div>').cloneNode(true) as any;
      _insert(root, () => show(flag, () => {
        const n = _template('<span>on</span>').cloneNode(true);
        return n;
      }, () => _template('<span>off</span>').cloneNode(true)));
      return root;
    });
    expect(html).toContain('<span>on</span>');
    expect(html).not.toContain('<span>off</span>');
  });

  it('serialises `each()` over a list', async () => {
    const { html } = await renderToString(() => {
      const [items] = signal([{ id: 1, label: 'a' }, { id: 2, label: 'b' }]);
      const root = _template('<ul></ul>').cloneNode(true) as any;
      _insert(root, () => each(items, (item) => {
        const li = _template('<li> </li>').cloneNode(true) as any;
        li.firstChild.data = item.label;
        return li;
      }, undefined, { key: (item: any) => item.id }));
      return root;
    });
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>a</li>');
    expect(html).toContain('<li>b</li>');
    expect(html).toContain('</ul>');
  });

  it('drops event handlers (no on* attributes emitted)', async () => {
    const { html } = await renderToString(() => {
      const root = _template('<button>click me</button>').cloneNode(true) as any;
      _delegate(root, 'click', () => {});
      return root;
    });
    expect(html).toBe('<button>click me</button>');
    // No event attribute (onclick=, $$click=) survives to the wire.
    expect(html).not.toMatch(/\bon[a-z]+\s*=/i);
    expect(html).not.toContain('$$click');
  });

  it('handles components that read computed values', async () => {
    function Greeting(props: { name: string }) {
      const upper = computed(() => (props.name || '').toUpperCase());
      const tpl = _template('<h1> </h1>');
      const el = tpl.cloneNode(true) as any;
      el.firstChild.data = upper();
      return el;
    }
    const { html } = await renderToString(() => _createComponent(Greeting, { name: 'ada' }));
    expect(html).toBe('<h1>ADA</h1>');
  });

  it('handles fragments', async () => {
    const { html } = await renderToString(() => {
      const a = _template('<p>a</p>').cloneNode(true);
      const b = _template('<p>b</p>').cloneNode(true);
      return _createFragment([a, b]);
    });
    expect(html).toBe('<p>a</p><p>b</p>');
  });

  it('escapes text content to prevent HTML injection', async () => {
    const { html } = await renderToString(() => {
      const root = _template('<div> </div>').cloneNode(true) as any;
      root.firstChild.data = '<script>alert(1)</script>';
      return root;
    });
    expect(html).toBe('<div>&lt;script&gt;alert(1)&lt;/script&gt;</div>');
  });

  it('unwraps a signal getter passed as a non-reactive child', async () => {
    // `{count}` in JSX (bare identifier — not a call) compiles to
    // `_insert(el, count)`. `count` is a function, so `_insert` should call it
    // inside a renderEffect. The final HTML should contain the unwrapped value,
    // not the function's source text.
    const { html } = await renderToString(() => {
      const [count] = signal(42);
      const root = _template('<p><!></p>').cloneNode(true) as any;
      _insert(root, count, root.childNodes[0]);
      return root;
    });
    expect(html).not.toContain('function');
    expect(html).toContain('42');
  });

  it('escapes attribute values set via _setProp', async () => {
    const { html } = await renderToString(() => {
      const root = _template('<a></a>').cloneNode(true) as any;
      _setProp(root, 'href', 'javascript:alert("xss")"');
      return root;
    });
    // The quote terminating the attr must be escaped — otherwise the
    // attribute would break out of its value.
    expect(html).not.toContain('alert("xss")"');
    expect(html).toContain('&quot;');
  });
});

describe('renderToStaticString', () => {
  it('renders compiled string emitters without installing the DOM shim', () => {
    const before = (globalThis as any).document;
    const { html, stateScript, state } = renderToStaticString(() => '<main><h1>Hi</h1></main>');
    expect(html).toBe('<main><h1>Hi</h1></main>');
    expect(stateScript).toBe('');
    expect(state).toEqual({});
    expect((globalThis as any).document).toBe(before);
  });

  it('sets isSSR while the static string emitter runs', async () => {
    const { isSSR } = await import('@mikata/runtime');
    expect(isSSR()).toBe(false);
    renderToStaticString(() => {
      expect(isSSR()).toBe(true);
      return '<p>server</p>';
    });
    expect(isSSR()).toBe(false);
  });

  it('preserves an outer SSR render state when called concurrently', async () => {
    const { createQuery } = await import('@mikata/store');
    const { isSSR } = await import('@mikata/runtime');
    let releaseQuery!: () => void;
    let observedDuringQueryResume = false;
    const queryGate = new Promise<void>((resolve) => {
      releaseQuery = resolve;
    });

    const pendingRender = renderToString(() => {
      const query = createQuery({
        key: () => 'static-overlap',
        fn: async () => {
          await queryGate;
          observedDuringQueryResume = isSSR();
          return 'ready';
        },
      });
      const root = _template('<p> </p>').cloneNode(true) as any;
      _insert(root, () => query.data() ?? 'loading');
      return root;
    });

    await Promise.resolve();
    const { html } = renderToStaticString(() => {
      expect(isSSR()).toBe(true);
      return '<span>static</span>';
    });
    expect(html).toBe('<span>static</span>');

    releaseQuery();
    await pendingRender;

    expect(observedDuringQueryResume).toBe(true);
    expect(isSSR()).toBe(false);
  });
});

describe('renderToString: query hydration', () => {
  it('awaits createQuery before emitting HTML and includes data in state', async () => {
    const { createQuery } = await import('@mikata/store');

    let fetchCount = 0;
    const { html, state, stateScript } = await renderToString(() => {
      const query = createQuery({
        key: () => 'user:1',
        fn: async () => {
          fetchCount++;
          return { name: 'Ada' };
        },
      });
      // Pretend this is a component that reads `query.data()`.
      const root = _template('<p> </p>').cloneNode(true) as any;
      _insert(root, () => query.data()?.name ?? 'loading');
      return root;
    });
    expect(fetchCount).toBe(1);
    expect(html).toContain('Ada');
    // Query data is keyed by the stable stringified key.
    expect(JSON.stringify(state)).toContain('Ada');
    expect(stateScript).toContain('<script>');
    expect(stateScript).toContain('window["__MIKATA_STATE__"]');
  });
});

describe('renderToString: queries sharing a key', () => {
  it('fetches once and renders the data in every instance', async () => {
    const { createQuery } = await import('@mikata/store');
    let fetchCount = 0;
    const { html } = await renderToString(() => {
      const root = _template('<div><p></p><p></p></div>').cloneNode(true) as any;
      for (const p of [root.firstChild, root.lastChild]) {
        const query = createQuery({
          key: () => 'shared',
          fn: async () => {
            fetchCount++;
            return 'Ada';
          },
        });
        _insert(p, () => query.data() ?? 'loading');
      }
      return root;
    });
    expect(fetchCount).toBe(1);
    expect(html).toBe('<div><p>Ada</p><p>Ada</p></div>');
  });

  it('does not retry failed queries during collection by default', async () => {
    const { createQuery } = await import('@mikata/store');
    let fetchCount = 0;
    const started = Date.now();
    await renderToString(() => {
      createQuery({
        key: () => 'down',
        fn: async () => {
          fetchCount++;
          throw new Error('upstream down');
        },
      });
      return _template('<p></p>').cloneNode(true);
    });
    expect(fetchCount).toBe(1);
    expect(Date.now() - started).toBeLessThan(500);
  });
});

describe('dom-shim install: restores prior globals', () => {
  it('does not leak after renderToString returns', async () => {
    const before = (globalThis as any).document;
    await renderToString(() => {
      const tpl = _template('<div></div>');
      return tpl.cloneNode(true);
    });
    const after = (globalThis as any).document;
    expect(after).toBe(before);
  });

  it('isSSR is only true during the render', async () => {
    const { isSSR } = await import('@mikata/runtime');
    expect(isSSR()).toBe(false);
    const before = globalThis.document;
    await renderToString(() => {
      expect(isSSR()).toBe(true);
      const shim = installShim();
      // An install inside a render shares the shim that is already active.
      expect(shim.document).toBe(document);
      shim.restore();
      return _template('<div></div>').cloneNode(true);
    });
    expect(isSSR()).toBe(false);
    expect(globalThis.document).toBe(before);
  });
});

describe('createQuery enabled option during SSR', () => {
  it('does not fetch a disabled query', async () => {
    const { createQuery } = await import('@mikata/store');
    const fn = vi.fn(async () => 'data');
    const { state } = await renderToString(() => {
      createQuery({ key: () => 'off', fn, enabled: () => false });
      return document.createElement('p');
    });
    expect(fn).not.toHaveBeenCalled();
    expect(state).toEqual({});
  });

  it('awaits a query that is enabled by the result of another', async () => {
    const { createQuery } = await import('@mikata/store');
    const { state } = await renderToString(() => {
      const user = createQuery({ key: () => 'user', fn: async () => ({ id: 7 }) });
      createQuery({
        key: () => ['posts', user.data()?.id],
        fn: async ([, id]) => `posts of ${id}`,
        enabled: () => user.data() !== undefined,
      });
      return document.createElement('p');
    });
    expect(Object.values(state)).toEqual([{ id: 7 }, 'posts of 7']);
  });
});

describe('concurrent SSR and renderToStream', () => {
  it('runs concurrent renderToString calls in parallel without cross-request state leaks', async () => {
    const { createQuery } = await import('@mikata/store');
    let started = 0;
    let bothStarted!: () => void;
    const gate = new Promise<void>((r) => { bothStarted = r; });

    const renderReq = (id: string) =>
      renderToString(() => {
        const q = createQuery({
          key: () => `req:${id}`,
          fn: async () => {
            started++;
            if (started === 2) bothStarted();
            await gate;
            return `payload:${id}`;
          },
        });
        const div = document.createElement('div');
        // Reactive text node via effect
        return div;
      });

    const [a, b] = await Promise.all([renderReq('A'), renderReq('B')]);
    expect(started).toBe(2);
    expect(Object.values(a.state)).toEqual(['payload:A']);
    expect(Object.values(b.state)).toEqual(['payload:B']);
  });

  it('renderToStream flushes Suspense shell first, then streams resolved replacement and state script', async () => {
    const { renderToStream } = await import('../src/index');
    const { Suspense } = await import('@mikata/runtime');
    const { createQuery } = await import('@mikata/store');

    let resolveFetch!: (val: string) => void;
    const onShellReady = vi.fn();
    const onAllReady = vi.fn();

    const stream = renderToStream(
      () =>
        Suspense({
          fallback: () => {
            const p = document.createElement('p');
            p.textContent = 'Loading...';
            return p;
          },
          children: () => {
            const q = createQuery({
              key: () => 'stream-user',
              fn: () => new Promise<string>((r) => { resolveFetch = r; }),
              suspend: true,
            });
            const span = document.createElement('span');
            span.textContent = q.data() ?? 'pending';
            return span;
          },
        }),
      { onShellReady, onAllReady },
    );

    const reader = stream.getReader();
    const decoder = new TextDecoder();

    // First chunk arrives BEFORE fetch resolves and contains the Suspense fallback
    const chunk1 = await reader.read();
    expect(chunk1.done).toBe(false);
    const html1 = decoder.decode(chunk1.value);
    expect(html1).toContain('Loading...');
    expect(onShellReady).toHaveBeenCalledTimes(1);
    expect(onAllReady).not.toHaveBeenCalled();

    // Resolve the query and read the replacement + state script chunk
    resolveFetch('Ada');
    const chunk2 = await reader.read();
    expect(chunk2.done).toBe(false);
    const html2 = decoder.decode(chunk2.value);
    expect(html2).toContain('<template id="__mkt_t_');
    expect(html2).toContain('__MIKATA_STATE__');
    expect(html2).toContain('Ada');

    const end = await reader.read();
    expect(end.done).toBe(true);
    expect(onAllReady).toHaveBeenCalledTimes(1);
  });

  it('renderToStream streams independent Suspense boundaries out-of-order without wrapping static shell', async () => {
    const { renderToStream } = await import('../src/index');
    const { Suspense } = await import('@mikata/runtime');
    const { createQuery } = await import('@mikata/store');

    let resolveFast!: (val: string) => void;
    let resolveSlow!: (val: string) => void;

    const stream = renderToStream(() => {
      const main = document.createElement('main');
      const header = document.createElement('h1');
      header.textContent = 'Static Shell';
      main.appendChild(header);

      main.appendChild(
        Suspense({
          fallback: () => {
            const p = document.createElement('p');
            p.textContent = 'Loading fast...';
            return p;
          },
          children: () => {
            const q = createQuery({
              key: () => 'fast-boundary',
              fn: () => new Promise<string>((r) => { resolveFast = r; }),
              suspend: true,
            });
            const span = document.createElement('span');
            _insert(span, () => q.data() ?? 'pending');
            return span;
          },
        }),
      );

      main.appendChild(
        Suspense({
          fallback: () => {
            const p = document.createElement('p');
            p.textContent = 'Loading slow...';
            return p;
          },
          children: () => {
            const q = createQuery({
              key: () => 'slow-boundary',
              fn: () => new Promise<string>((r) => { resolveSlow = r; }),
              suspend: true,
            });
            const span = document.createElement('span');
            _insert(span, () => q.data() ?? 'pending');
            return span;
          },
        }),
      );

      return main;
    });

    const reader = stream.getReader();
    const decoder = new TextDecoder();

    // Chunk 1: unwrapped static shell + two per-boundary fallback slots
    const chunk1 = await reader.read();
    expect(chunk1.done).toBe(false);
    const html1 = decoder.decode(chunk1.value);
    expect(html1.startsWith('<main><h1>Static Shell</h1>')).toBe(true);
    expect(html1).toContain('Loading fast...');
    expect(html1).toContain('Loading slow...');

    // Resolve fast boundary while slow is still pending — streams immediately!
    resolveFast('FastData');
    const chunk2 = await reader.read();
    expect(chunk2.done).toBe(false);
    const html2 = decoder.decode(chunk2.value);
    expect(html2).toContain('<span>FastData</span>');
    expect(html2).not.toContain('SlowData');
    expect(html2).not.toContain('__MIKATA_STATE__');

    // Resolve slow boundary — streams final boundary + state script
    resolveSlow('SlowData');
    const chunk3 = await reader.read();
    expect(chunk3.done).toBe(false);
    const html3 = decoder.decode(chunk3.value);
    expect(html3).toContain('<span>SlowData</span>');
    expect(html3).toContain('__MIKATA_STATE__');

    const end = await reader.read();
    expect(end.done).toBe(true);
  });
});

describe('SSR string-emitter helpers (_ssr*)', () => {
  it('distinguishes trusted _ssr markup from untrusted user strings and renders attrs/styles safely', async () => {
    const {
      _ssr,
      _ssrEscape,
      _ssrInsert,
      _ssrClass,
      _ssrStyle,
      _ssrAttr,
      _ssrSpread,
      _ssrComponent,
      renderToStaticString,
      renderToString,
    } = await import('../src/index');

    const Child = (props: { label: string }) =>
      _ssr(`<em>${_ssrEscape(props.label)}</em>`);

    const renderPage = () =>
      _ssr(
        `<div${_ssrClass(['card', { active: true, hidden: false }])}` +
        `${_ssrStyle({ backgroundColor: '#fff', opacity: 1 })}` +
        `${_ssrAttr('data-id', '42')}` +
        `${_ssrSpread({ title: 'a"b', disabled: true, onClick: () => {}, 'bad attr': 'x' })}>` +
        `${_ssrInsert('<script>alert(1)</script>')}` +
        `${_ssrInsert(_ssrComponent(Child, { label: 'Safe & Sound' }))}` +
        `</div>`,
      );

    const expected =
      '<div class="card active" style="background-color: #fff; opacity: 1;" data-id="42" title="a&quot;b" disabled>' +
      '&lt;script&gt;alert(1)&lt;/script&gt;' +
      '<em>Safe &amp; Sound</em>' +
      '</div>';

    expect(renderToStaticString(renderPage).html).toBe(expected);
    expect((await renderToString(renderPage, { skipQueryCollection: true })).html).toBe(expected);
  });
});
