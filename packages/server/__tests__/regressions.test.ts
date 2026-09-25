/**
 * Regression tests for the SSR fixes from the architecture review:
 * wrapper-free ErrorBoundary / Suspense hydration, root-level swaps in
 * renderToString, the reference-counted shim and O(1) sibling lookups.
 */
import { describe, it, expect } from 'vitest';
import { signal, flushSync, getCurrentScope } from '@mikata/reactivity';
import {
  _template,
  _createComponent,
  hydrate,
  show,
  each,
  _insert,
  ErrorBoundary,
  Suspense,
  SUSPENSE_CONTEXT_KEY,
  type SuspenseBoundary,
} from '@mikata/runtime';
import { renderToString } from '../src/index';
import { installShim, type SNode } from '../src/dom-shim';

function mountSsr(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

function register(isLoading: () => boolean): void {
  let scope = getCurrentScope();
  while (scope) {
    const boundary = scope.getContext(SUSPENSE_CONTEXT_KEY) as SuspenseBoundary | undefined;
    if (boundary) {
      boundary.register(isLoading as never);
      return;
    }
    scope = scope.parent;
  }
}

function label(node: SNode | null): string | null {
  return node ? (node.firstChild as unknown as { data: string }).data : null;
}

describe('ErrorBoundary SSR + hydration', () => {
  it('emits no wrapper and hydrates the server node in place', async () => {
    const build = () =>
      _createComponent(ErrorBoundary as never, {
        fallback: () => document.createTextNode('err'),
        get children() {
          return _template('<p class="x">ok</p>').cloneNode(true);
        },
      });
    const { html } = await renderToString(build);
    expect(html).toBe('<p class="x">ok</p>');

    const container = mountSsr(html);
    const serverP = container.firstChild;
    const dispose = hydrate(build, container);
    try {
      expect(container.innerHTML).toBe('<p class="x">ok</p>');
      expect(container.firstChild).toBe(serverP);
    } finally {
      dispose();
    }
  });

  it('serializes the fallback when a child throws during setup', async () => {
    const build = () =>
      _createComponent(ErrorBoundary as never, {
        fallback: (err: Error) => {
          const p = _template('<p class="err"> </p>').cloneNode(true) as HTMLElement;
          (p.firstChild as Text).data = err.message;
          return p;
        },
        get children() {
          return _createComponent(() => {
            throw new Error('nope');
          }, {});
        },
      });
    const { html } = await renderToString(build);
    expect(html).toBe('<p class="err">nope</p>');
  });
});

describe('Suspense SSR + hydration', () => {
  it('keeps the server markup when the data is ready on the client', async () => {
    const build = () =>
      _createComponent(Suspense as never, {
        fallback: () => document.createTextNode('loading'),
        children: () => _template('<p class="x">ok</p>').cloneNode(true),
      });
    const { html } = await renderToString(build);
    expect(html).toBe('<p class="x">ok</p>');

    const container = mountSsr(html);
    const serverP = container.firstChild;
    const dispose = hydrate(build, container);
    try {
      // Before the fix hydration emptied the container.
      expect(container.innerHTML).toBe('<p class="x">ok</p>');
      expect(container.firstChild).toBe(serverP);
    } finally {
      dispose();
    }
  });

  it('shows a fresh fallback over adopted children until client data arrives', async () => {
    const serverBuild = () =>
      _createComponent(Suspense as never, {
        fallback: () => document.createTextNode('loading'),
        children: () => _template('<p class="x">ok</p>').cloneNode(true),
      });
    const { html } = await renderToString(serverBuild);

    const [loading, setLoading] = signal(true);
    const clientBuild = () =>
      _createComponent(Suspense as never, {
        fallback: () => _template('<i>loading</i>').cloneNode(true),
        children: () => {
          register(loading);
          return _template('<p class="x">ok</p>').cloneNode(true);
        },
      });
    const container = mountSsr(html);
    const serverP = container.firstChild;
    const dispose = hydrate(clientBuild, container);
    try {
      expect(container.innerHTML).toBe('<i>loading</i>');
      setLoading(false);
      flushSync();
      expect(container.firstChild).toBe(serverP);
      expect(container.innerHTML).toBe('<p class="x">ok</p>');
    } finally {
      dispose();
    }
  });
});

describe('renderToString root swaps', () => {
  it('serializes the node a root-level show() swapped in during the flush', async () => {
    const build = () => {
      const [ready, setReady] = signal(false);
      const node = show(
        ready,
        () => _template('<b>ready</b>').cloneNode(true) as Node,
        () => _template('<i>waiting</i>').cloneNode(true) as Node,
      );
      setReady(true);
      return node;
    };
    const { html } = await renderToString(build);
    expect(html).toBe('<b>ready</b>');
  });
});

describe('dom shim', () => {
  it('is reference-counted across overlapping installs', () => {
    const before = globalThis.document;
    const outer = installShim();
    const inner = installShim();
    expect(inner.document).toBe(outer.document);
    expect(globalThis.document).toBe(outer.document as unknown);

    inner.restore();
    inner.restore(); // idempotent: must not release the outer reference
    expect(globalThis.document).toBe(outer.document as unknown);

    outer.restore();
    expect(globalThis.document).toBe(before);
  });

  it('keeps sibling navigation correct across mutations', () => {
    const shim = installShim();
    try {
      const doc = shim.document;
      const parent = doc.createElement('ul') as unknown as SNode;
      const items = ['a', 'b', 'c', 'd'].map((t) => {
        const li = doc.createElement('li') as unknown as SNode;
        li.appendChild(doc.createTextNode(t) as unknown as SNode);
        parent.appendChild(li);
        return li;
      });

      expect(label(items[0]!.nextSibling)).toBe('b');
      parent.removeChild(items[1]!);
      expect(label(items[0]!.nextSibling)).toBe('c');
      expect(label(items[3]!.previousSibling)).toBe('c');

      parent.insertBefore(items[1]!, items[0]!);
      expect(label(parent.firstChild)).toBe('b');
      expect(label(items[1]!.nextSibling)).toBe('a');

      // Moving an earlier sibling lands immediately before the reference.
      parent.insertBefore(items[1]!, items[3]!);
      const order: string[] = [];
      for (let n = parent.firstChild; n; n = n.nextSibling) order.push(label(n)!);
      expect(order).toEqual(['a', 'c', 'b', 'd']);

      const replacement = doc.createElement('li') as unknown as SNode;
      replacement.appendChild(doc.createTextNode('z') as unknown as SNode);
      parent.replaceChild(replacement, items[2]!);
      expect(label(items[0]!.nextSibling)).toBe('z');
      expect(label(replacement.nextSibling)).toBe('b');
    } finally {
      shim.restore();
    }
  });

  it('walks thousands of siblings in linear time', () => {
    const shim = installShim();
    try {
      const doc = shim.document;
      const parent = doc.createElement('div') as unknown as SNode;
      for (let i = 0; i < 50000; i++) {
        parent.appendChild(doc.createComment('x') as unknown as SNode);
      }
      const start = performance.now();
      let count = 0;
      for (let n = parent.firstChild; n; n = n.nextSibling) count++;
      expect(count).toBe(50000);
      expect(performance.now() - start).toBeLessThan(500);
    } finally {
      shim.restore();
    }
  });
});

describe('hydrating control flow that adopted no rows', () => {
  function listBuilder(withFallback: boolean) {
    let setItems!: (next: string[]) => void;
    const build = () => {
      const [items, set] = signal<string[]>([]);
      setItems = set;
      const root = _template('<ul></ul>').cloneNode(true) as HTMLElement;
      _insert(root, () =>
        each(
          items,
          (item) => {
            const li = _template('<li> </li>').cloneNode(true) as HTMLElement;
            (li.firstChild as Text).data = item;
            return li;
          },
          withFallback
            ? () => _template('<p>empty</p>').cloneNode(true) as HTMLElement
            : undefined,
        ),
      );
      return root;
    };
    return { build, setItems: (next: string[]) => setItems(next) };
  }

  it('renders items added after hydrating an empty each()', async () => {
    const { build, setItems } = listBuilder(false);
    const { html } = await renderToString(build);
    const container = mountSsr(html);
    const dispose = hydrate(build, container);
    setItems(['a', 'b']);
    flushSync();
    expect(container.innerHTML).toBe('<ul><li>a</li><li>b</li><!--each--></ul>');
    dispose();
  });

  it('swaps the adopted fallback out when items arrive', async () => {
    const { build, setItems } = listBuilder(true);
    const { html } = await renderToString(build);
    expect(html).toBe('<ul><p>empty</p><!--each--></ul>');
    const container = mountSsr(html);
    const fallback = container.querySelector('p');
    const dispose = hydrate(build, container);
    // Adopted in place, not rebuilt.
    expect(container.querySelector('p')).toBe(fallback);
    setItems(['a']);
    flushSync();
    expect(container.innerHTML).toBe('<ul><li>a</li><!--each--></ul>');
    setItems([]);
    flushSync();
    expect(container.innerHTML).toBe('<ul><p>empty</p><!--each--></ul>');
    dispose();
  });

  it('keeps a single marker when hydrating a non-empty each()', async () => {
    const build = () => {
      const root = _template('<ul></ul>').cloneNode(true) as HTMLElement;
      _insert(root, () =>
        each(
          () => ['a'],
          (item) => {
            const li = _template('<li> </li>').cloneNode(true) as HTMLElement;
            (li.firstChild as Text).data = item;
            return li;
          },
        ),
      );
      return root;
    };
    const { html } = await renderToString(build);
    const container = mountSsr(html);
    const dispose = hydrate(build, container);
    expect(container.innerHTML).toBe(html);
    dispose();
  });

  it('renders a keepAlive show() that hydrated falsy with no fallback', async () => {
    let setOpen!: (v: boolean) => void;
    const build = () => {
      const [open, set] = signal(false);
      setOpen = set;
      const root = _template('<div></div>').cloneNode(true) as HTMLElement;
      _insert(root, () =>
        show(open, () => _template('<b>on</b>').cloneNode(true) as HTMLElement, undefined, {
          keepAlive: true,
        }),
      );
      return root;
    };
    const { html } = await renderToString(build);
    const container = mountSsr(html);
    const dispose = hydrate(build, container);
    setOpen(true);
    flushSync();
    expect(container.querySelector('b')?.textContent).toBe('on');
    dispose();
  });
});
