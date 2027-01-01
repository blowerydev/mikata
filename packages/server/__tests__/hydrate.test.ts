import { describe, it, expect, vi } from 'vitest';
import { signal, flushSync, renderEffect } from '@mikata/reactivity';
import {
  _template,
  _insert,
  _delegate,
  _setProp,
  _createComponent,
  adoptElement,
  hydrate,
} from '@mikata/runtime';
import { renderToString } from '../src/index';

/**
 * End-to-end SSR -> hydrate round-trip tests.
 *
 * Each test wraps the "component" in a factory so templates get re-parsed
 * per call. `renderToString` installs the server DOM shim before invoking
 * the factory, then restores it; the subsequent `hydrate()` call runs the
 * same factory with jsdom's document active. This mirrors what happens in
 * practice, where the module is loaded once per environment and each load
 * parses its templates against whatever `document` is live.
 *
 * The factories drive the runtime helpers directly (the shapes the JSX
 * compiler emits) so the tests don't need Babel wired into the test env.
 *
 * The key property these tests establish: the nodes the server emitted
 * are the *exact same* nodes the client uses after hydration. Identity
 * is checked with `toBe` on captured references - if hydration were
 * building fresh DOM, those references would point at orphans.
 */

/** Parse a server HTML string into a fresh jsdom container. */
function mountSsr(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

describe('hydrate: round-trip with server output', () => {
  it('adopts a single static element without reparenting it', async () => {
    const build = () =>
      _template('<div class="card">hello</div>').cloneNode(true) as HTMLElement;

    const { html } = await renderToString(build);
    expect(html).toBe('<div class="card">hello</div>');

    const container = mountSsr(html);
    const originalCard = container.firstChild;
    expect(originalCard).toBeTruthy();

    const dispose = hydrate(build, container);
    try {
      expect(container.firstChild).toBe(originalCard);
      expect((container.firstChild as HTMLElement).className).toBe('card');
    } finally {
      dispose();
    }
  });

  it('adopts text-baked dynamic content without replacing the text node', async () => {
    const build = () => {
      const [count] = signal(3);
      const root = _template('<span> </span>').cloneNode(true) as HTMLElement;
      const text = root.firstChild as Text;
      text.data = String(count());
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toBe('<span>3</span>');

    const container = mountSsr(html);
    const originalSpan = container.firstChild as HTMLElement;
    const originalText = originalSpan.firstChild;

    const dispose = hydrate(build, container);
    try {
      expect(container.firstChild).toBe(originalSpan);
      expect((container.firstChild as HTMLElement).firstChild).toBe(originalText);
      expect((originalText as Text).data).toBe('3');
    } finally {
      dispose();
    }
  });

  it('adopts a middle dynamic slot sandwiched by static siblings', async () => {
    // Shape the compiler emits for:
    //   <article><h1>Title</h1><!>inserted<h2>Footer</h2></article>
    // where the middle slot is a dynamic element (a component or node).
    // Template: <article><h1>Title</h1><!><h2>Footer</h2></article>
    // After SSR: <article><h1>Title</h1><div class="slot">content</div><h2>Footer</h2></article>
    const build = () => {
      const root = _template(
        '<article><h1>Title</h1><!><h2>Footer</h2></article>',
      ).cloneNode(true) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      _insert(
        root,
        () =>
          _template('<div class="slot">content</div>').cloneNode(true) as Node,
        marker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    // The empty marker must be stripped so SSR sibling count matches
    // template sibling count (3).
    expect(html).toBe(
      '<article><h1>Title</h1><div class="slot">content</div><h2>Footer</h2></article>',
    );

    const container = mountSsr(html);
    const article = container.firstChild as HTMLElement;
    const h1 = article.childNodes[0];
    const slot = article.childNodes[1];
    const h2 = article.childNodes[2];

    const dispose = hydrate(build, container);
    try {
      // Structure preserved, nodes adopted, no duplicates.
      expect(article.childNodes.length).toBe(3);
      expect(article.childNodes[0]).toBe(h1);
      expect(article.childNodes[1]).toBe(slot);
      expect(article.childNodes[2]).toBe(h2);
      expect((slot as HTMLElement).className).toBe('slot');
    } finally {
      dispose();
    }
  });

  it('adopts two middle dynamic slots in the same parent', async () => {
    // Shape: <div><h2>A</h2><!>alpha<h2>B</h2><!>beta</div>
    // Navigation to the second slot steps over the first one, so it has to
    // land on the second dynamic, not on a neighbouring static element.
    const build = () => {
      const root = _template(
        '<div><h2>A</h2><!><h2>B</h2><!></div>',
      ).cloneNode(true) as HTMLElement;
      const firstMarker = root.childNodes[1] as Node;
      const secondMarker = root.childNodes[3] as Node;
      _insert(
        root,
        () => _template('<p class="one">alpha</p>').cloneNode(true) as Node,
        firstMarker,
      );
      _insert(
        root,
        () => _template('<p class="two">beta</p>').cloneNode(true) as Node,
        secondMarker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toBe(
      '<div><h2>A</h2><p class="one">alpha</p><h2>B</h2><p class="two">beta</p></div>',
    );

    const container = mountSsr(html);
    const div = container.firstChild as HTMLElement;
    const original = Array.from(div.childNodes);

    const dispose = hydrate(build, container);
    try {
      expect(div.childNodes.length).toBe(4);
      for (let i = 0; i < original.length; i++) {
        expect(div.childNodes[i]).toBe(original[i]);
      }
      expect((div.childNodes[1] as HTMLElement).className).toBe('one');
      expect((div.childNodes[3] as HTMLElement).className).toBe('two');
    } finally {
      dispose();
    }
  });

  it('adopts a trailing dynamic slot (no compiler marker)', async () => {
    // Marker-less `_insert` after a static sibling. The compiler emits a
    // `<!>` marker for this shape; hand-written calls can omit it.
    const build = () => {
      const root = _template('<section><h1>Hi</h1></section>').cloneNode(
        true,
      ) as HTMLElement;
      _insert(
        root,
        () => _template('<p class="tail">bye</p>').cloneNode(true) as Node,
      );
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toBe('<section><h1>Hi</h1><p class="tail">bye</p></section>');

    const container = mountSsr(html);
    const section = container.firstChild as HTMLElement;
    const h1 = section.childNodes[0];
    const tail = section.childNodes[1];

    const dispose = hydrate(build, container);
    try {
      expect(section.childNodes.length).toBe(2);
      expect(section.childNodes[0]).toBe(h1);
      expect(section.childNodes[1]).toBe(tail);
    } finally {
      dispose();
    }
  });

  it('delegated click handlers fire on adopted elements', async () => {
    const onClick = vi.fn();
    const build = () => {
      const root = _template('<button>go</button>').cloneNode(
        true,
      ) as HTMLElement;
      _delegate(root, 'click', onClick);
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toBe('<button>go</button>');

    const container = mountSsr(html);
    document.body.appendChild(container);
    try {
      const btn = container.firstChild as HTMLElement;

      const dispose = hydrate(build, container);
      try {
        // Must be the same button - if hydrate rebuilt the DOM, our pre-captured
        // reference would be an orphan and wouldn't fire from a click on the
        // document-attached tree.
        expect(container.firstChild).toBe(btn);
        btn.click();
        expect(onClick).toHaveBeenCalledTimes(1);
      } finally {
        dispose();
      }
    } finally {
      document.body.removeChild(container);
    }
  });

  it('reactive update after hydration swaps content in place', async () => {
    // After the first hydration pass, _insert has to remember a still-live
    // anchor so subsequent reactive updates don't try to insertBefore
    // against a node it just removed.
    const [label, setLabel] = signal('first');

    const build = () => {
      const root = _template(
        '<article><h1>T</h1><!><h2>F</h2></article>',
      ).cloneNode(true) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      _insert(
        root,
        () => {
          const p = _template('<p> </p>').cloneNode(true) as HTMLElement;
          (p.firstChild as Text).data = label();
          return p;
        },
        marker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toBe('<article><h1>T</h1><p>first</p><h2>F</h2></article>');

    const container = mountSsr(html);
    const article = container.firstChild as HTMLElement;
    const h1 = article.childNodes[0];
    const h2 = article.childNodes[2];

    const dispose = hydrate(build, container);
    try {
      setLabel('second');
      flushSync();

      expect(article.childNodes.length).toBe(3);
      // Static siblings were not displaced.
      expect(article.childNodes[0]).toBe(h1);
      expect(article.childNodes[2]).toBe(h2);
      // Middle slot swapped to the new paragraph.
      const middle = article.childNodes[1] as HTMLElement;
      expect(middle.tagName).toBe('P');
      expect(middle.textContent).toBe('second');
    } finally {
      dispose();
    }
  });

  it('adopts a nested component tree', async () => {
    // Component boundaries should not confuse adoption: the child component
    // also does `_template().cloneNode(true)` which routes through the
    // adoption cursor and should pick up the next unclaimed server node.
    function Card(props: { text: string }) {
      const el = _template('<div class="card"> </div>').cloneNode(
        true,
      ) as HTMLElement;
      (el.firstChild as Text).data = props.text;
      return el;
    }

    const build = () => {
      const root = _template('<main><h1>Top</h1><!></main>').cloneNode(
        true,
      ) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      _insert(
        root,
        () => _createComponent(Card, { text: 'hello' }),
        marker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toBe('<main><h1>Top</h1><div class="card">hello</div></main>');

    const container = mountSsr(html);
    const main = container.firstChild as HTMLElement;
    const card = main.childNodes[1];
    expect((card as HTMLElement).className).toBe('card');

    const dispose = hydrate(build, container);
    try {
      expect(main.childNodes.length).toBe(2);
      expect(main.childNodes[1]).toBe(card);
    } finally {
      dispose();
    }
  });

  it('_setProp on an adopted element does not reparent it', async () => {
    // Properties set during hydration must flow onto the already-live node,
    // not a fresh clone.
    const build = () => {
      const root = _template('<input>').cloneNode(true) as HTMLInputElement;
      _setProp(root, 'value', 'seed');
      _setProp(root, 'data-kind', 'text');
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toContain('<input');
    expect(html).toContain('data-kind="text"');

    const container = mountSsr(html);
    const input = container.firstChild as HTMLInputElement;

    const dispose = hydrate(build, container);
    try {
      expect(container.firstChild).toBe(input);
      expect(input.value).toBe('seed');
      expect(input.getAttribute('data-kind')).toBe('text');
    } finally {
      dispose();
    }
  });
});

describe('hydrate: multi-node dynamic slots in mid-tree', () => {
  // A dynamic slot that renders an array of nodes (`arr.map`, fragments,
  // etc.) puts N nodes at a spot the template reserved for one. The runtime
  // wraps them in a single `<mkt-slot>`; otherwise the compiler's
  // `.nextSibling×K` navigation past the slot would land mid-array and
  // writes meant for the next static sibling would clobber the wrong element.
  it('adopts an array of mapped items between static siblings', async () => {
    const build = () => {
      const root = _template(
        '<article><h1>X</h1><!><h2>Y</h2></article>',
      ).cloneNode(true) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      const items = ['a', 'b', 'c'];
      _insert(
        root,
        () =>
          items.map((label) => {
            const p = _template('<p> </p>').cloneNode(true) as HTMLElement;
            (p.firstChild as Text).data = label;
            return p;
          }),
        marker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    // Comments mark multi-node content at a mid-tree slot, so that hydration
    // can count it as one node, like the template does.
    expect(html).toContain('<article data-mkt-slots><h1>X</h1><!--mkt-slot');
    expect(html).not.toContain('<mkt-slot');
    expect(html).toContain('<p>a</p><p>b</p><p>c</p>');
    expect(html).toContain('<h2>Y</h2></article>');

    const container = mountSsr(html);
    const article = container.firstChild as HTMLElement;
    const h1 = article.childNodes[0];
    const h2 = article.childNodes[article.childNodes.length - 1];

    const dispose = hydrate(build, container);
    try {
      // Static siblings intact.
      expect(article.firstChild).toBe(h1);
      expect(article.lastChild).toBe(h2);
      // The three mapped items are children, in order.
      const paragraphs = article.querySelectorAll(':scope > p');
      expect(paragraphs.length).toBe(3);
      expect(
        Array.from(paragraphs).map((n) => n.textContent),
      ).toEqual(['a', 'b', 'c']);
    } finally {
      dispose();
    }
  });

  it('keeps reactive output that grows from 1 to many in its place', async () => {
    const [items, setItems] = signal<string[]>(['one']);

    const build = () => {
      const root = _template(
        '<div><header>head</header><!><footer>foot</footer></div>',
      ).cloneNode(true) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      _insert(
        root,
        () =>
          items().map((label) => {
            const p = _template('<p> </p>').cloneNode(true) as HTMLElement;
            (p.firstChild as Text).data = label;
            return p;
          }),
        marker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toContain('<header>head</header><p>one</p><footer>foot</footer>');
    expect(html).not.toContain('<mkt-slot');

    const container = mountSsr(html);
    const root = container.firstChild as HTMLElement;
    const header = root.firstChild as HTMLElement;
    const footer = root.lastChild as HTMLElement;

    const dispose = hydrate(build, container);
    try {
      setItems(['a', 'b', 'c']);
      flushSync();

      // Statics still anchored.
      expect(root.firstChild).toBe(header);
      expect(root.lastChild).toBe(footer);
      expect([...root.children].map((child) => child.textContent)).toEqual(['head', 'a', 'b', 'c', 'foot']);
    } finally {
      dispose();
    }
  });

  it('static sibling after a multi-node slot keeps its dynamic text', async () => {
    // A dynamic slot renders 3 items, then the compiled code walks to the
    // next static sibling (the <h2>) and writes into its text node. If the
    // SSR sibling count were out of sync, the "next static" would be a
    // mid-array item and its text would be overwritten instead.
    const build = () => {
      const root = _template(
        '<article><h1>t</h1><!><h2> </h2></article>',
      ).cloneNode(true) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      const nextStatic = marker.nextSibling as HTMLElement;
      _insert(
        root,
        () =>
          ['a', 'b', 'c'].map((label) => {
            const p = _template('<p> </p>').cloneNode(true) as HTMLElement;
            (p.firstChild as Text).data = label;
            return p;
          }),
        marker,
      );
      // Like compiled code, find the static sibling before filling the slot.
      (nextStatic.firstChild as Text).data = 'subtitle';
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toContain('<h2>subtitle</h2></article>');
    expect(html).toContain('<p>a</p><p>b</p><p>c</p>');

    const container = mountSsr(html);
    const article = container.firstChild as HTMLElement;
    const h2Before = article.lastChild as HTMLElement;
    expect(h2Before.tagName).toBe('H2');
    expect(h2Before.textContent).toBe('subtitle');

    const dispose = hydrate(build, container);
    try {
      const h2After = article.lastChild as HTMLElement;
      expect(h2After.tagName).toBe('H2');
      expect(h2After.textContent).toBe('subtitle');
      // Each mapped <p> should retain its original 'a'/'b'/'c' — if the
      // compiled navigation lands on a middle paragraph instead of the
      // static h2 and writes 'subtitle' there, the letters get clobbered.
      // With the `<mkt-slot>` wrapper, exactly one child sits between h1
      // and h2, and compiled nav walks cleanly to h2.
      const paragraphs = Array.from(article.querySelectorAll('p'));
      expect(paragraphs.map((p) => p.textContent)).toEqual(['a', 'b', 'c']);
    } finally {
      dispose();
    }
  });
});

describe('adoptElement: imperative components hydrate cleanly', () => {
  // Building with document.createElement + appendChild bypasses the adoption
  // cursor, so it can't reuse server nodes. `adoptElement` gives imperative
  // components the hydration machinery JSX components get for free.
  it('adopts the server-rendered root instead of creating a fresh one', async () => {
    const build = () =>
      adoptElement<HTMLButtonElement>('button', (el) => {
        el.className = 'adopt-btn';
        el.textContent = 'go';
      });

    const { html } = await renderToString(build);
    expect(html).toBe('<button class="adopt-btn">go</button>');

    const container = mountSsr(html);
    const serverBtn = container.firstChild as HTMLButtonElement;

    const dispose = hydrate(build, container);
    try {
      // Same node, not a fresh one - this is the whole point.
      expect(container.firstChild).toBe(serverBtn);
      expect(serverBtn.className).toBe('adopt-btn');
    } finally {
      dispose();
    }
  });

  it('scopes nested adoptElement calls to the parent element', async () => {
    // Nested `adoptElement` calls inside a setup auto-attach to the
    // enclosing element and adopt from its subtree. The user doesn't
    // write `appendChild` - manual re-parenting during hydration would
    // shuffle already-adopted children out of order.
    const build = () =>
      adoptElement<HTMLDivElement>('div', (root) => {
        root.className = 'outer';
        adoptElement<HTMLSpanElement>('span', (el) => {
          el.className = 'label';
          el.textContent = 'hi';
        });
        adoptElement<HTMLSpanElement>('span', (el) => {
          el.className = 'icon';
        });
      });

    const { html } = await renderToString(build);
    expect(html).toBe(
      '<div class="outer"><span class="label">hi</span><span class="icon"></span></div>',
    );

    const container = mountSsr(html);
    const root = container.firstChild as HTMLElement;
    const origLabel = root.children[0];
    const origIcon = root.children[1];

    const dispose = hydrate(build, container);
    try {
      // Nodes from the server survived adoption, un-reparented.
      expect(root.children[0]).toBe(origLabel);
      expect(root.children[1]).toBe(origIcon);
      expect((origLabel as HTMLElement).className).toBe('label');
      expect((origIcon as HTMLElement).className).toBe('icon');
    } finally {
      dispose();
    }
  });

  it('reactive effects attached inside setup target the adopted node', async () => {
    // renderEffects registered in `setup` should write to the server's
    // button, not an orphan. Verified by capturing the server button
    // and watching its className change when the source signal fires.
    const [variant, setVariant] = signal('primary');

    const build = () =>
      adoptElement<HTMLButtonElement>('button', (el) => {
        // renderEffect reads the signal and mutates the adopted element.
        // If adoptElement handed back a fresh detached node the write
        // wouldn't be visible in `container` after the signal changes.
        renderEffect(() => {
          el.className = `btn btn--${variant()}`;
        });
      });

    const { html } = await renderToString(build);
    expect(html).toBe('<button class="btn btn--primary"></button>');

    const container = mountSsr(html);
    const serverBtn = container.firstChild as HTMLButtonElement;

    const dispose = hydrate(build, container);
    try {
      expect(container.firstChild).toBe(serverBtn);
      expect(serverBtn.className).toBe('btn btn--primary');
      setVariant('outline');
      flushSync();
      // The class write lands on the SAME adopted button, not an orphan.
      expect(serverBtn.className).toBe('btn btn--outline');
    } finally {
      dispose();
    }
  });

  it('throws in dev when the cursor points at a wrong-tag node', () => {
    // The classic "component called outside its JSX slot" footprint:
    // the server emitted a <div class="playground">, but the client
    // asks adoptElement for a <button> at the same cursor position.
    // Without the dev-mode assert, adoptElement would silently fall
    // back to a fresh <button>, consume the <div> off the cursor, and
    // the crash would surface frames away in an unrelated component.
    const container = document.createElement('div');
    container.innerHTML = '<div class="playground">contents</div>';

    const buildWrongTag = () =>
      adoptElement<HTMLButtonElement>('button', () => {});

    expect(() => hydrate(buildWrongTag, container)).toThrow(
      /adoptElement\("button"\) mismatch.*<div\.playground>/s,
    );
  });
});

describe('renderToString({ verifyHydration: true })', () => {
  it('succeeds on a well-formed tree', async () => {
    const build = () => {
      const root = _template(
        '<article><h1>OK</h1><!><h2>end</h2></article>',
      ).cloneNode(true) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      _insert(
        root,
        () => _template('<p>middle</p>').cloneNode(true) as Node,
        marker,
      );
      return root;
    };

    // Shouldn't throw - the verify pass runs hydrate() internally and
    // confirms the tree walks cleanly. A broken version of the
    // serialiser or the runtime would surface here as a thrown error
    // with the rendered HTML attached.
    const { html } = await renderToString(build, { verifyHydration: true });
    expect(html).toBe(
      '<article><h1>OK</h1><p>middle</p><h2>end</h2></article>',
    );
  });

  it('wraps the underlying error with HTML context when hydration throws', async () => {
    // Renders on the server, then navigates past its own structure when
    // the markup is hydrated.
    let passes = 0;
    const build = () => {
      const root = _template('<div><span>only</span></div>').cloneNode(
        true,
      ) as HTMLElement;
      if (++passes === 1) return root;
      const first = root.firstChild as HTMLElement;
      const bogus = (first.nextSibling as unknown as Node).childNodes; // throws
      void bogus;
      return root;
    };

    await expect(
      renderToString(build, { verifyHydration: true }),
    ).rejects.toThrow(/hydration verify failed[\s\S]*of null/);
  });
});

describe('hydrate: show() with a multi-root fragment branch', () => {
  it('wraps the branch in <mkt-slot> on the server, adopts it, and toggles after hydration', async () => {
    const { show, _createFragment } = await import('@mikata/runtime');
    let setOn!: (v: boolean) => void;

    const build = () => {
      const [on, set] = signal(true);
      setOn = set;
      const root = _template(
        '<section><h1>T</h1><!><p>after</p></section>',
      ).cloneNode(true) as HTMLElement;
      const marker = root.childNodes[1] as Node;
      _insert(
        root,
        () =>
          show(
            () => on(),
            () => {
              const a = _template('<span>a</span>').cloneNode(true) as HTMLElement;
              const b = _template('<span>b</span>').cloneNode(true) as HTMLElement;
              return _createFragment([a, b]);
            },
            () => _template('<em>off</em>').cloneNode(true) as HTMLElement,
          ),
        marker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    // The multi-root branch serializes as one structural node.
    expect(html).toContain('<mkt-slot');
    expect(html).toContain('<span>a</span><span>b</span>');
    expect(html).toContain('<p>after</p>');

    const container = mountSsr(html);
    const section = container.firstChild as HTMLElement;
    const originalA = section.querySelectorAll('span')[0];
    const h1 = section.firstChild;

    const dispose = hydrate(build, container);
    try {
      // Adopted, not rebuilt.
      expect(section.querySelectorAll('span')[0]).toBe(originalA);
      expect(section.firstChild).toBe(h1);
      expect(section.textContent).toBe('Tabafter');

      // Post-hydration toggles swap the whole branch both ways.
      setOn(false);
      flushSync();
      expect(section.textContent).toBe('Toffafter');
      expect(section.querySelectorAll('span')).toHaveLength(0);

      setOn(true);
      flushSync();
      expect(section.textContent).toBe('Tabafter');
      expect(section.querySelectorAll('span')).toHaveLength(2);
    } finally {
      dispose();
    }
  });
});

describe('hydrate: portal() and static lists', () => {
  it('leaves portal content to the client', async () => {
    const { portal } = await import('@mikata/runtime');
    const target = document.createElement('div');
    target.id = 'portal-target';
    document.body.appendChild(target);
    const build = () => {
      const root = _template('<main><!><p>after</p></main>').cloneNode(true) as HTMLElement;
      const marker = root.firstChild!;
      const after = root.firstChild!.nextSibling as HTMLElement;
      _insert(root, () => portal(
        () => _template('<b>modal</b>').cloneNode(true),
        '#portal-target',
      ), marker);
      after.className = 'wired';
      return root;
    };
    const { html } = await renderToString(build);
    expect(html).toContain('<!--portal-->');
    expect(html).not.toContain('modal');

    const root = mountSsr(html);
    const p = root.querySelector('p');
    const dispose = hydrate(build, root);
    expect(target.innerHTML).toBe('<b>modal</b>');
    expect(root.innerHTML).toBe('<main><!--portal--><p class="wired">after</p></main>');
    expect(root.querySelector('p')).toBe(p);
    dispose();
    expect(target.innerHTML).toBe('');
    target.remove();
  });

  it.each([
    ['rows', ['a', 'b'], 'ab'],
    ['fallback', [], 'none'],
  ])('adopts the %s of a static each() without subscribing', async (_kind, initial, text) => {
    const { each } = await import('@mikata/runtime');
    let set!: (v: string[]) => void;
    const item = (s: string) => {
      const li = _template('<li> </li>').cloneNode(true) as HTMLElement;
      (li.firstChild as Text).data = s;
      return li;
    };
    const build = () => {
      const [list, setList] = signal<string[]>(initial);
      set = setList;
      const root = _template('<ul></ul>').cloneNode(true) as HTMLElement;
      _insert(root, () => each(list, item, () => item('none'), { static: true }));
      return root;
    };
    const { html } = await renderToString(build);
    const root = mountSsr(html);
    const li = root.querySelector('li');
    const dispose = hydrate(build, root);
    expect(root.querySelector('li')).toBe(li);
    set(['x', 'y', 'z']);
    flushSync();
    expect(root.textContent).toBe(text);
    dispose();
  });

  it('anchors initially-empty show() without fallback so later toggles insert into DOM', async () => {
    const { show } = await import('@mikata/runtime');
    const [open, setOpen] = signal(false);

    const build = () => {
      const root = _template('<li><div>Header</div><!></li>').cloneNode(true) as HTMLElement;
      const marker = root.firstChild!.nextSibling!;
      _insert(
        root,
        () =>
          show(
            () => open(),
            () => {
              const ul = _template('<ul><li>Child</li></ul>').cloneNode(true) as HTMLElement;
              return ul;
            },
          ),
        marker,
      );
      return root;
    };

    const { html } = await renderToString(build);
    expect(html).toContain('<!--show-->');
    expect(html).not.toContain('<ul>');

    const container = mountSsr(html);
    const li = container.firstChild as HTMLElement;
    const dispose = hydrate(build, container);
    try {
      expect(li.querySelector('ul')).toBeNull();

      setOpen(true);
      flushSync();
      expect(li.querySelector('ul')?.textContent).toBe('Child');

      setOpen(false);
      flushSync();
      expect(li.querySelector('ul')).toBeNull();

      setOpen(true);
      flushSync();
      expect(li.querySelector('ul')?.textContent).toBe('Child');
    } finally {
      dispose();
    }
  });

  it('anchors initially-unmatched switchMatch() and null Dynamic() during hydration', async () => {
    const { switchMatch, Dynamic } = await import('@mikata/runtime');
    const [mode, setMode] = signal<'none' | 'ready'>('none');
    const Ready = () => _template('<span>Ready</span>').cloneNode(true) as HTMLElement;
    const [comp, setComp] = signal<(() => Node) | null>(null);

    const build = () => {
      const root = _template('<div><!><!></div>').cloneNode(true) as HTMLElement;
      const m1 = root.firstChild!;
      const m2 = m1.nextSibling!;
      _insert(
        root,
        () =>
          switchMatch(mode, {
            ready: () => _template('<b>Matched</b>').cloneNode(true) as HTMLElement,
          }),
        m1,
      );
      _insert(
        root,
        () => Dynamic({ get component() { return comp(); } }),
        m2,
      );
      return root;
    };

    const { html } = await renderToString(build);
    const container = mountSsr(html);
    const dispose = hydrate(build, container);
    try {
      expect(container.textContent).toBe('');

      setMode('ready');
      setComp(() => Ready);
      flushSync();

      expect(container.querySelector('b')?.textContent).toBe('Matched');
      expect(container.querySelector('span')?.textContent).toBe('Ready');
    } finally {
      dispose();
    }
  });
});

describe('hydrate: fragments in mid-tree slots', () => {
  // each() and keepAlive show() return one DocumentFragment holding many
  // nodes. The slot has to count those nodes, or later siblings are found at
  // the wrong position.
  const row = (label: string) => {
    const a = _template('<a> </a>').cloneNode(true) as HTMLElement;
    (a.firstChild as Text).data = label;
    return a;
  };

  it('keeps siblings after each() aligned and the list reactive', async () => {
    const { each, show } = await import('@mikata/runtime');
    let setItems!: (v: string[]) => void;

    const build = () => {
      const [items, set] = signal<string[]>(['a', 'b', 'c']);
      setItems = set;
      const root = _template('<nav><!><!><!></nav>').cloneNode(true) as HTMLElement;
      // The compiler resolves every marker before the first insert.
      const heading = root.firstChild!;
      const list = root.firstChild!.nextSibling!;
      const footer = root.firstChild!.nextSibling!.nextSibling!;
      _insert(root, () => show(
        () => items().length > 0,
        () => _template('<strong>Title</strong>').cloneNode(true),
      ), heading);
      _insert(root, () => each(items, row), list);
      _insert(root, () => show(() => items().length > 0, () => {
        const div = _template('<div><i></i><b></b><u></u></div>').cloneNode(true) as HTMLElement;
        (div.firstChild!.nextSibling!.nextSibling as HTMLElement).className = 'wired';
        return div;
      }), footer);
      return root;
    };

    const { html } = await renderToString(build);
    const container = mountSsr(html);
    const nav = container.firstChild as HTMLElement;
    const serverRows = Array.from(nav.querySelectorAll('a'));
    const serverFooter = nav.querySelector('div');

    const dispose = hydrate(build, container);
    try {
      expect(Array.from(nav.querySelectorAll('a'))).toEqual(serverRows);
      expect(nav.querySelector('div')).toBe(serverFooter);
      expect(nav.querySelectorAll('u.wired')).toHaveLength(1);

      setItems(['c', 'd']);
      flushSync();
      expect(nav.textContent).toBe('Titlecd');
      expect(nav.lastElementChild).toBe(serverFooter);

      setItems([]);
      flushSync();
      expect(nav.textContent).toBe('');

      setItems(['e']);
      flushSync();
      expect(nav.textContent).toBe('Titlee');
      expect(nav.lastElementChild?.localName).toBe('div');
    } finally {
      dispose();
    }
  });

  it('keeps siblings after a keepAlive show() aligned', async () => {
    const { show } = await import('@mikata/runtime');
    let setOn!: (v: boolean) => void;
    let after!: HTMLElement;
    const build = () => {
      const [on, set] = signal(true);
      setOn = set;
      const root = _template('<main><h1>T</h1><!><p></p></main>').cloneNode(true) as HTMLElement;
      const marker = root.firstChild!.nextSibling!;
      after = root.firstChild!.nextSibling!.nextSibling as HTMLElement;
      _insert(root, () => show(on, () => row('panel'), { keepAlive: true }), marker);
            return root;
    };
    const { html } = await renderToString(build);
    const container = mountSsr(html);
    const p = container.querySelector('p');
    const dispose = hydrate(build, container);
    try {
      expect(after).toBe(p);
      setOn(false);
      flushSync();
      expect((container.querySelector('a')!.parentNode as HTMLElement).style.display).toBe('none');
    } finally {
      dispose();
    }
  });

  it.each([
    ['rows', ['a', 'b']],
    ['no rows', []],
  ])('keeps siblings aligned after a static each() with %s', async (_kind, items) => {
    const { each } = await import('@mikata/runtime');
    for (const reactive of [true, false]) {
      let after!: HTMLElement;
      const build = () => {
        const root = _template('<main><h1>T</h1><!><p></p></main>').cloneNode(true) as HTMLElement;
        const marker = root.firstChild!.nextSibling!;
        after = root.firstChild!.nextSibling!.nextSibling as HTMLElement;
        const list = () => each(() => items, row, { static: true });
        _insert(root, reactive ? list : list(), marker);
                return root;
      };
      const { html } = await renderToString(build);
      const container = mountSsr(html);
      const p = container.querySelector('p');
      const dispose = hydrate(build, container);
      expect(after).toBe(p);
      expect(container.textContent).toBe('T' + items.join(''));
      dispose();
    }
  });

  it('writes the wrapper of a branch in a table as comments, and verifies them', async () => {
    const { show, _createFragment } = await import('@mikata/runtime');
    const build = () => {
      const root = _template('<table><tbody></tbody></table>').cloneNode(true) as HTMLElement;
      _insert(root.firstChild as HTMLElement, show(() => true, () => _createFragment(
        [1, 2].map(() => _template('<tr><td>x</td></tr>').cloneNode(true)),
      )));
      return root;
    };
    const { html } = await renderToString(build, { verifyHydration: true });
    expect(html).toMatch(
      /^<table><tbody data-mkt-slots><!--mkt-slot [^>]*-->(<tr><td>x<\/td><\/tr>){2}<!--\/mkt-slot--><\/tbody><\/table>$/,
    );
  });

  it.each([
    ['<select><option>a</option><!><option>z</option></select>', '<option>x</option>', 'select'],
    ['<svg><circle></circle><!><circle></circle></svg>', '<circle></circle>', 'svg'],
    ['<table><tr></tr><!><tr></tr></table>', '<tr></tr>', 'table'],
  ])('writes the wrapper of a list in %s as comments, and verifies them', async (page, row, tag) => {
    const build = () => {
      const root = _template(page).cloneNode(true) as HTMLElement;
      const parent = (root.firstChild as HTMLElement).tagName.toUpperCase() === 'TBODY'
        ? root.firstChild as HTMLElement
        : root;
      _insert(
        parent, () => [1, 2].map(() => _template(row).cloneNode(true)), parent.firstChild!.nextSibling!,
      );
      return root;
    };
    const { html } = await renderToString(build, { verifyHydration: true });
    expect(html).toMatch(new RegExp(`^<${tag}`));
    expect(html).toContain(`<!--mkt-slot-->${row}${row}<!--/mkt-slot-->`);
    expect(html).toContain(' data-mkt-slots>');
    expect(html).not.toContain('<mkt-slot');
  });

  it('marks the slots of HTML inside of SVG', async () => {
    const build = () => {
      const root = _template('<svg><foreignObject><p>a<!>z</p></foreignObject></svg>').cloneNode(true) as HTMLElement;
      const p = root.firstChild!.firstChild as HTMLElement;
      _insert(p, () => ['1', '2'], p.firstChild!.nextSibling!);
      return root;
    };
    expect((await renderToString(build)).html).toContain('<foreignobject><p data-mkt-slots>a<!--mkt-slot');
  });

  it('leaves rows unwrapped where the HTML parser would move the wrapper', async () => {
    let after!: HTMLElement;
    const build = () => {
      const root = _template(
        '<section><table><tbody><tr><th>H</th></tr><!></tbody></table><p></p></section>',
      ).cloneNode(true) as HTMLElement;
      const body = root.firstChild!.firstChild as HTMLElement;
      const marker = body.firstChild!.nextSibling!;
      after = root.firstChild!.nextSibling as HTMLElement;
      _insert(body, () => ['1', '2'].map((label) => {
        const tr = _template('<tr><td> </td></tr>').cloneNode(true) as HTMLElement;
        (tr.firstChild!.firstChild as Text).data = label;
        return tr;
      }), marker);
            return root;
    };
    const { html } = await renderToString(build);
    expect(html).not.toContain('<mkt-slot');
    const container = mountSsr(html);
    const rows = Array.from(container.querySelectorAll('tr'));
    const p = container.querySelector('p');
    const dispose = hydrate(build, container);
    try {
      expect(Array.from(container.querySelectorAll('tr'))).toEqual(rows);
      expect(after).toBe(p);
    } finally {
      dispose();
    }
  });
});
