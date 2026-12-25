import { describe, it, expect } from 'vitest';
import { installShim } from '../src/dom-shim';
import { serializeNode } from '../src/serialize';

describe('dom-shim: element basics', () => {
  it('creates an element with attributes, class and style', () => {
    const shim = installShim();
    try {
      const el = shim.document.createElement('div') as unknown as {
        setAttribute(k: string, v: string): void;
        className: string;
        style: { cssText: string };
      };
      el.setAttribute('id', 'root');
      el.className = 'a b';
      el.style.cssText = 'color: red;';
      expect(serializeNode(el as any)).toBe('<div class="a b" style="color: red;" id="root"></div>');
    } finally {
      shim.restore();
    }
  });

  it('appendChild / removeChild / replaceChild maintain parentNode', () => {
    const shim = installShim();
    try {
      const parent = shim.document.createElement('ul');
      const a = shim.document.createElement('li');
      const b = shim.document.createElement('li');
      parent.appendChild(a);
      parent.appendChild(b);
      expect(a.parentNode).toBe(parent);
      parent.removeChild(a);
      expect(a.parentNode).toBeNull();
      expect(parent.childNodes.length).toBe(1);

      const c = shim.document.createElement('li');
      parent.replaceChild(c, b);
      expect(b.parentNode).toBeNull();
      expect(c.parentNode).toBe(parent);
    } finally {
      shim.restore();
    }
  });

  it('insertBefore inserts at the right index and inlines fragments', () => {
    const shim = installShim();
    try {
      const parent = shim.document.createElement('div');
      const a = shim.document.createElement('span');
      const c = shim.document.createElement('span');
      parent.appendChild(a);
      parent.appendChild(c);

      const frag = shim.document.createDocumentFragment();
      const b1 = shim.document.createElement('b');
      const b2 = shim.document.createElement('i');
      frag.appendChild(b1);
      frag.appendChild(b2);
      parent.insertBefore(frag, c);

      expect(parent.childNodes.length).toBe(4);
      expect(parent.childNodes[0]).toBe(a);
      expect(parent.childNodes[1]).toBe(b1);
      expect(parent.childNodes[2]).toBe(b2);
      expect(parent.childNodes[3]).toBe(c);
      expect(frag.childNodes.length).toBe(0);
    } finally {
      shim.restore();
    }
  });
});

describe('dom-shim: template parsing + cloneNode', () => {
  it('parses a simple template and clones deeply', () => {
    const shim = installShim();
    try {
      const tpl = shim.document.createElement('template') as unknown as {
        innerHTML: string;
        content: { firstChild: any };
        firstChild: any;
      };
      tpl.innerHTML = '<div class="row"><span>a</span></div>';

      const first = tpl.content.firstChild;
      expect(first).toBeTruthy();
      expect(first.tagName).toBe('DIV');
      expect(first.className).toBe('row');
      const child = first.firstChild;
      expect(child.tagName).toBe('SPAN');
      expect(child.firstChild.data).toBe('a');

      const clone = first.cloneNode(true);
      // Deep clone: separate identity
      expect(clone).not.toBe(first);
      expect(clone.firstChild).not.toBe(first.firstChild);
      expect(clone.className).toBe('row');
      expect(serializeNode(clone)).toBe('<div class="row"><span>a</span></div>');
    } finally {
      shim.restore();
    }
  });

  it('parses compiler-emitted <!> placeholders as comment nodes but drops them on serialize', () => {
    // The DOM shim must parse `<!>` as a comment so the runtime can use it
    // as an insertion anchor on the server. Serialization, however, strips
    // empty comments: after rendering, the tree looks like
    // `[static, content, <!>, static]` — keeping the `<!>` in the HTML
    // would desync the client's index-based navigation, which walks
    // template-structure (`[static, <!>, static]`).
    const shim = installShim();
    try {
      const tpl = shim.document.createElement('template') as unknown as {
        innerHTML: string;
        content: any;
      };
      tpl.innerHTML = '<p>Count: <!>!</p>';
      const p = tpl.content.firstChild;
      expect(p.childNodes.length).toBe(3);
      expect(p.childNodes[1].nodeType).toBe(8); // Comment
      expect(serializeNode(tpl.content)).toBe('<p>Count: !</p>');
    } finally {
      shim.restore();
    }
  });

  it('handles void elements without a closing tag', () => {
    const shim = installShim();
    try {
      const tpl = shim.document.createElement('template') as unknown as {
        innerHTML: string;
        content: any;
      };
      tpl.innerHTML = '<div><br><input type="text"></div>';
      const out = serializeNode(tpl.content);
      expect(out).toBe('<div><br><input type="text"></div>');
    } finally {
      shim.restore();
    }
  });
});

describe('dom-shim: attribute names', () => {
  it('rejects names the browser would reject, like the real DOM', () => {
    const shim = installShim();
    try {
      const el = shim.document.createElement('div');
      expect(() => el.setAttribute('x onmouseover=alert(1) y', '1')).toThrow(/not a valid attribute name/);
      expect(() => el.setAttribute('a"b', '1')).toThrow();
      el.setAttribute('data-ok', '1');
      el.setAttribute('xlink:href', '#a');
      expect(serializeNode(el as never)).toBe('<div data-ok="1" xlink:href="#a"></div>');
    } finally {
      shim.restore();
    }
  });
});

describe('style and innerHTML after earlier writes', () => {
  function withShim(run: (doc: any) => void) {
    const shim = installShim();
    try { run(shim.document); } finally { shim.restore(); }
  }

  it('keeps cssText when a property is set or removed afterwards', () => withShim((doc) => {
    const el = doc.createElement('div');
    el.style.cssText = 'color: red; background: url("a;b:c.png"); --x: 1px';
    el.style.setProperty('color', 'blue');
    el.style.setProperty('margin', '0');
    expect(el.style.removeProperty('--x')).toBe('1px');
    expect(el.style.cssText).toBe('color: blue; background: url("a;b:c.png"); margin: 0;');
  }));

  it('reads innerHTML from the current children', () => withShim((doc) => {
    const el = doc.createElement('div');
    el.innerHTML = '<b>a</b>';
    el.appendChild(doc.createTextNode('c'));
    expect(el.innerHTML).toBe('<b>a</b>c');
    el.textContent = '<';
    expect(el.innerHTML).toBe('&lt;');
  }));

  it('round-trips raw text elements', () => withShim((doc) => {
    const html = '<style>a > b::after { content: "<&"; }</style><script>if (a < b && c) x("</b>");</script><i>&lt;</i>';
    const el = doc.createElement('div');
    el.innerHTML = html;
    expect(el.childNodes).toHaveLength(3);
    expect(serializeNode(el)).toBe(`<div>${html}</div>`);
    expect(el.innerHTML).toBe(html);
  }));

  it('does not let raw text close its element', () => withShim((doc) => {
    const style = doc.createElement('style');
    style.textContent = 'a{}</style><script>alert(1)</script>';
    expect(serializeNode(style)).toBe('<style>a{}<\\/style><script>alert(1)</script></style>');
    const script = doc.createElement('script');
    script.textContent = 'x("</SCRIPT><!--")';
    expect(serializeNode(script)).toBe('<script>x("<\\/SCRIPT><\\!--")</script>');
  }));
});
