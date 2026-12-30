import { describe, it, expect, vi } from 'vitest';
import { signal, effect, reactive, computed, flushSync, onCleanup } from '@mikata/reactivity';
import {
  _createElement,
  _setProp,
  _insert,
  _createComponent,
  _createFragment,
  _spread,
  render,
  show,
  each,
  switchMatch,
  Dynamic,
  createContext,
  provide,
  inject,
  onMount,
  createDerivedSignal,
  _template,
} from '../src/index';

describe('DOM helpers', () => {
  it('_createElement creates an element', () => {
    const el = _createElement('div');
    expect(el.tagName).toBe('DIV');
  });

  it('_template clones simple elements with deep clone semantics', () => {
    const template = _template('<li> </li>') as HTMLElement;
    const deep = template.cloneNode(true) as HTMLElement;
    const shallow = template.cloneNode(false) as HTMLElement;

    expect(deep.tagName).toBe('LI');
    expect(deep.childNodes).toHaveLength(1);
    expect(deep.textContent).toBe(' ');
    expect(shallow.tagName).toBe('LI');
    expect(shallow.childNodes).toHaveLength(0);
  });

  it('_setProp sets class', () => {
    const el = _createElement('div');
    _setProp(el, 'class', 'container');
    expect(el.className).toBe('container');
  });

  it('_setProp sets style as string', () => {
    const el = _createElement('div');
    _setProp(el, 'style', 'color: red');
    expect(el.style.color).toBe('red');
  });

  it('_setProp sets style as object', () => {
    const el = _createElement('div');
    _setProp(el, 'style', { color: 'blue', fontSize: '14px' });
    expect(el.style.color).toBe('blue');
    expect(el.style.fontSize).toBe('14px');
  });

  it('_setProp removes omitted keys from previous style objects', () => {
    const el = _createElement('div');
    _setProp(el, 'style', { color: 'red', fontSize: '14px' });
    _setProp(el, 'style', { fontSize: '16px' });
    expect(el.style.color).toBe('');
    expect(el.style.fontSize).toBe('16px');
  });

  it('_setProp sets boolean attributes', () => {
    const el = _createElement('input') as HTMLInputElement;
    _setProp(el, 'disabled', true);
    expect(el.disabled).toBe(true);
    _setProp(el, 'disabled', false);
    expect(el.disabled).toBe(false);
  });

  it('_setProp removes attribute when null', () => {
    const el = _createElement('div');
    el.setAttribute('data-x', 'value');
    _setProp(el, 'data-x', null);
    expect(el.hasAttribute('data-x')).toBe(false);
  });

  it('_insert appends a static text child', () => {
    const parent = _createElement('div');
    _insert(parent, () => 'Hello');
    flushSync();
    expect(parent.textContent).toBe('Hello');
  });

  it('_insert handles reactive text', () => {
    const [text, setText] = signal('hello');
    const parent = _createElement('div');
    _insert(parent, () => text());
    expect(parent.textContent).toBe('hello');

    setText('world');
    flushSync();
    expect(parent.textContent).toBe('world');
  });

  it('_createFragment creates a fragment', () => {
    const frag = _createFragment([
      document.createTextNode('A'),
      document.createTextNode('B'),
    ]);
    expect(frag.childNodes.length).toBe(2);
  });

  it('_spread swaps event listeners on prop change instead of accumulating', () => {
    const el = _createElement('button');
    const [handler, setHandler] = signal<() => void>(() => {});

    const counts = { a: 0, b: 0 };
    const handlerA = () => { counts.a++; };
    const handlerB = () => { counts.b++; };

    setHandler(() => handlerA);
    _spread(el, () => ({ onClick: handler() }));
    el.dispatchEvent(new MouseEvent('click'));
    expect(counts).toEqual({ a: 1, b: 0 });

    // Swap handler - the old one must be removed so the click only fires B.
    setHandler(() => handlerB);
    flushSync();
    el.dispatchEvent(new MouseEvent('click'));
    expect(counts).toEqual({ a: 1, b: 1 });

    // Remove handler entirely.
    setHandler(() => undefined as unknown as () => void);
    flushSync();
    el.dispatchEvent(new MouseEvent('click'));
    expect(counts).toEqual({ a: 1, b: 1 });
  });

  it('_setProp warns in dev when innerHTML contains script-like content', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = _createElement('div');

    _setProp(el, 'innerHTML', '<p>hello</p>');
    expect(warn).not.toHaveBeenCalled();

    _setProp(el, 'innerHTML', '<script>alert(1)</script>');
    expect(warn).toHaveBeenCalledTimes(1);

    _setProp(el, 'innerHTML', '<img src=x onerror=alert(1)>');
    expect(warn).toHaveBeenCalledTimes(2);

    _setProp(el, 'innerHTML', '<a href="javascript:alert(1)">');
    expect(warn).toHaveBeenCalledTimes(3);

    warn.mockRestore();
  });
});

describe('Component', () => {
  it('_createComponent creates a component', () => {
    function Hello() {
      const el = _createElement('span');
      el.textContent = 'Hello';
      return el;
    }

    const node = _createComponent(Hello, {});
    expect(node).toBeInstanceOf(HTMLSpanElement);
    expect((node as HTMLElement).textContent).toBe('Hello');
  });

  it('_createComponent passes props', () => {
    function Greet(props: { name: string }) {
      const el = _createElement('span');
      el.textContent = `Hi ${props.name}`;
      return el;
    }

    const node = _createComponent(Greet, { name: 'World' });
    expect((node as HTMLElement).textContent).toBe('Hi World');
  });

  it('_createComponent with reactive props via getters', () => {
    const [name, setName] = signal('Alice');

    function Greet(props: { name: string }) {
      const el = _createElement('span');
      // Simulate what compiler does: renderEffect reading props
      _insert(el, () => props.name);
      return el;
    }

    const container = _createElement('div');
    const node = _createComponent(Greet, {
      get name() { return name(); },
    });
    container.appendChild(node);

    expect(container.textContent).toBe('Alice');

    setName('Bob');
    flushSync();
    expect(container.textContent).toBe('Bob');
  });

  it('freezes props to block mutation inside the component', () => {
    function Bad(props: { x: number }) {
      // Reading works; writing must throw.
      expect(() => {
        (props as { x: number }).x = 99;
      }).toThrow(TypeError);
      return _createElement('span');
    }
    _createComponent(Bad, { x: 1 });
  });
});

describe('render', () => {
  it('mounts a component and returns dispose', () => {
    const container = _createElement('div');

    const dispose = render(() => {
      const el = _createElement('p');
      el.textContent = 'Hello Mikata';
      return el;
    }, container);

    expect(container.innerHTML).toBe('<p>Hello Mikata</p>');

    dispose();
    expect(container.innerHTML).toBe('');
  });
});

describe('show()', () => {
  it('renders when condition is truthy', () => {
    const container = _createElement('div');
    const node = show(
      () => true,
      () => {
        const el = _createElement('span');
        el.textContent = 'visible';
        return el;
      }
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('visible');
  });

  it('renders fallback when condition is falsy', () => {
    const container = _createElement('div');
    const node = show(
      () => false,
      () => {
        const el = _createElement('span');
        el.textContent = 'visible';
        return el;
      },
      () => {
        const el = _createElement('span');
        el.textContent = 'fallback';
        return el;
      }
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('fallback');
  });

  it('switches between render and fallback reactively', () => {
    const [loggedIn, setLoggedIn] = signal(false);
    const container = _createElement('div');

    const node = show(
      () => loggedIn(),
      () => {
        const el = _createElement('span');
        el.textContent = 'dashboard';
        return el;
      },
      () => {
        const el = _createElement('span');
        el.textContent = 'login';
        return el;
      }
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('login');

    setLoggedIn(true);
    flushSync();
    expect(container.textContent).toBe('dashboard');

    setLoggedIn(false);
    flushSync();
    expect(container.textContent).toBe('login');
  });

  it('supports static branches without branch cleanup scopes', () => {
    const [open, setOpen] = signal(false);
    const container = _createElement('div');

    const node = show(
      () => open(),
      () => {
        const el = _createElement('strong');
        el.textContent = 'expanded';
        return el;
      },
      () => {
        const el = _createElement('em');
        el.textContent = 'collapsed';
        return el;
      },
      { static: true },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('collapsed');

    setOpen(true);
    flushSync();
    expect(container.textContent).toBe('expanded');

    setOpen(false);
    flushSync();
    expect(container.textContent).toBe('collapsed');
  });
});

describe('each()', () => {
  it('renders a list of items', () => {
    const container = _createElement('div');
    const items = reactive({ list: ['a', 'b', 'c'] });

    const node = each(
      () => items.list,
      (item) => {
        const el = _createElement('span');
        el.textContent = item;
        return el;
      }
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('abc');
  });

  it('renders fallback for empty list', () => {
    const container = _createElement('div');

    const node = each(
      () => [] as string[],
      (item) => {
        const el = _createElement('span');
        el.textContent = item;
        return el;
      },
      () => {
        const el = _createElement('span');
        el.textContent = 'empty';
        return el;
      }
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('empty');
  });

  it('renders static lists once without reconciling later source changes', () => {
    const container = _createElement('div');
    const [items, setItems] = signal(['a', 'b']);

    const node = each(
      items,
      (item) => {
        const el = _createElement('span');
        el.textContent = item;
        return el;
      },
      undefined,
      { static: true },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('ab');

    setItems(['c', 'd']);
    flushSync();
    expect(container.textContent).toBe('ab');
  });

  it('updates index accessors when keyed rows are reused', () => {
    const container = _createElement('div');
    const [items, setItems] = signal([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ]);

    const node = each(
      items,
      (item, index) => {
        const el = _createElement('span');
        _insert(el, () => `${item.label}:${index()}`);
        return el;
      },
      undefined,
      { key: (item) => item.id },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('A:0B:1C:2');

    setItems([
      { id: 'c', label: 'C' },
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    flushSync();
    expect(container.textContent).toBe('C:0A:1B:2');
  });
});

describe('switchMatch()', () => {
  it('renders the matching case', () => {
    const container = _createElement('div');
    const [status, setStatus] = signal<'loading' | 'success' | 'error'>('loading');

    const node = switchMatch(
      () => status(),
      {
        loading: () => {
          const el = _createElement('span');
          el.textContent = 'loading...';
          return el;
        },
        success: () => {
          const el = _createElement('span');
          el.textContent = 'done!';
          return el;
        },
        error: () => {
          const el = _createElement('span');
          el.textContent = 'error!';
          return el;
        },
      }
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('loading...');

    setStatus('success');
    flushSync();
    expect(container.textContent).toBe('done!');

    setStatus('error');
    flushSync();
    expect(container.textContent).toBe('error!');
  });
});

describe('Dynamic', () => {
  function Red(props: { label: string }) {
    const el = _createElement('span');
    el.setAttribute('data-kind', 'red');
    _insert(el, () => props.label);
    return el;
  }
  function Blue(props: { label: string }) {
    const el = _createElement('strong');
    el.setAttribute('data-kind', 'blue');
    _insert(el, () => props.label);
    return el;
  }

  it('swaps components when the `component` prop changes', () => {
const container = _createElement('div');
    const [Comp, setComp] = signal<((p: { label: string }) => Node) | null>(Red);
    const node = _createComponent(Dynamic, {
      get component() { return Comp() as never; },
      label: 'hi',
    });
    container.appendChild(node);
    flushSync();
    expect(container.querySelector('[data-kind="red"]')?.textContent).toBe('hi');

    setComp(() => Blue);
    flushSync();
    expect(container.querySelector('[data-kind="red"]')).toBe(null);
    expect(container.querySelector('[data-kind="blue"]')?.textContent).toBe('hi');
  });

  it('forwards reactive props to the active component', () => {
const container = _createElement('div');
    const [label, setLabel] = signal('a');
    const node = _createComponent(Dynamic, {
      component: Red as never,
      get label() { return label(); },
    });
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('a');

    setLabel('b');
    flushSync();
    expect(container.textContent).toBe('b');
  });

  it('renders nothing when component is null', () => {
const container = _createElement('div');
    const [Comp, setComp] = signal<((p: { label: string }) => Node) | null>(null);
    const node = _createComponent(Dynamic, {
      get component() { return Comp() as never; },
      label: 'x',
    });
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('');

    setComp(() => Red);
    flushSync();
    expect(container.textContent).toBe('x');
  });

  it('disposes the previous component scope on swap', () => {
const cleanups: string[] = [];
    function A() {
      onCleanup(() => cleanups.push('A'));
      const el = _createElement('span');
      el.textContent = 'A';
      return el;
    }
    function B() {
      const el = _createElement('span');
      el.textContent = 'B';
      return el;
    }
    const container = _createElement('div');
    const [Comp, setComp] = signal<(() => Node) | null>(A);
    const node = _createComponent(Dynamic, {
      get component() { return Comp() as never; },
    });
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('A');

    setComp(() => B);
    flushSync();
    expect(container.textContent).toBe('B');
    expect(cleanups).toEqual(['A']);
  });
});

describe('context', () => {
  it('provide and inject pass values through scope', () => {
    const ThemeCtx = createContext<string>('light');
    let injectedValue: string | undefined;

    render(() => {
      provide(ThemeCtx, 'dark');

      return _createComponent(() => {
        injectedValue = inject(ThemeCtx);
        return _createElement('div');
      }, {});
    }, _createElement('div'));

    expect(injectedValue).toBe('dark');
  });

  it('provider with lazy children getter resolves context for descendants', () => {
    // Mirrors what the JSX compiler emits: children passed as a getter so
    // they evaluate inside the provider's setup scope, after provide() runs.
    const Ctx = createContext<string>('default');
    let injectedValue: string | undefined;

    function Provider(props: { children: Node }) {
      provide(Ctx, 'from-provider');
      const div = _createElement('div');
      div.appendChild(props.children);
      return div;
    }

    function Child() {
      injectedValue = inject(Ctx);
      return _createElement('span');
    }

    render(
      () =>
        _createComponent(Provider, {
          get children() {
            return _createComponent(Child, {});
          },
        } as any),
      _createElement('div'),
    );

    expect(injectedValue).toBe('from-provider');
  });

  it('uses default value when no provider', () => {
    const ThemeCtx = createContext<string>('light');
    let injectedValue: string | undefined;

    render(() => {
      return _createComponent(() => {
        injectedValue = inject(ThemeCtx);
        return _createElement('div');
      }, {});
    }, _createElement('div'));

    expect(injectedValue).toBe('light');
  });
});

describe('onMount', () => {
  it('runs after component setup', async () => {
    const events: string[] = [];

    render(() => {
      events.push('setup');
      onMount(() => events.push('mounted'));
      return _createElement('div');
    }, _createElement('div'));

    expect(events).toEqual(['setup']);

    // onMount uses queueMicrotask
    await new Promise((r) => queueMicrotask(r));
    expect(events).toEqual(['setup', 'mounted']);
  });
});

describe('createDerivedSignal', () => {
  it('mirrors a getter so destructured reads stay current', () => {
    const [name, setName] = signal<string | undefined>('Alice');
    const mirrored = createDerivedSignal(() => name(), 'default');

    expect(mirrored()).toBe('Alice');
    setName('Bob');
    flushSync();
    expect(mirrored()).toBe('Bob');
  });

  it('falls back when the getter returns null or undefined', () => {
    const [value, setValue] = signal<string | null | undefined>(undefined);
    const mirrored = createDerivedSignal(() => value(), 'fallback');

    expect(mirrored()).toBe('fallback');
    setValue('real');
    flushSync();
    expect(mirrored()).toBe('real');
    setValue(null);
    flushSync();
    expect(mirrored()).toBe('fallback');
  });
});

describe('show() keepAlive', () => {
  it('keeps both branches in the DOM and toggles visibility', () => {
    const [on, setOn] = signal(false);
    const container = _createElement('div');

    const node = show(
      () => on(),
      () => {
        const el = _createElement('span');
        el.textContent = 'visible';
        return el;
      },
      () => {
        const el = _createElement('span');
        el.textContent = 'fallback';
        return el;
      },
      { keepAlive: true },
    );
    container.appendChild(node);
    flushSync();

    // Falsy start: fallback rendered, no rendered branch yet.
    expect(container.textContent).toContain('fallback');
    expect(container.querySelectorAll('div').length).toBe(1);

    setOn(true);
    flushSync();
    // Both wrappers now exist; rendered is visible, fallback is hidden.
    const wrappers = container.querySelectorAll('div');
    expect(wrappers.length).toBe(2);
    const visibleTexts = Array.from(wrappers)
      .filter((w) => (w as HTMLElement).style.display !== 'none')
      .map((w) => w.textContent);
    expect(visibleTexts).toEqual(['visible']);

    setOn(false);
    flushSync();
    const nowVisible = Array.from(container.querySelectorAll('div'))
      .filter((w) => (w as HTMLElement).style.display !== 'none')
      .map((w) => w.textContent);
    expect(nowVisible).toEqual(['fallback']);
  });

  it('does not re-run render() when the truthy value changes', () => {
    const [count, setCount] = signal(1);
    const calls: number[] = [];
    const container = _createElement('div');

    const node = show(
      () => count(),
      (v) => {
        calls.push(v);
        const el = _createElement('span');
        el.textContent = `v=${v}`;
        return el;
      },
      undefined,
      { keepAlive: true },
    );
    container.appendChild(node);
    flushSync();
    expect(calls).toEqual([1]);

    setCount(2);
    flushSync();
    // keepAlive renders once; users should use signals inside for updates.
    expect(calls).toEqual([1]);
  });
});

describe('multi-root (fragment) branches', () => {
  it('show() swaps a multi-root fragment branch both ways', () => {
    const [on, setOn] = signal(true);
    const container = _createElement('div');

    const node = show(
      () => on(),
      () => {
        const a = _createElement('span');
        a.textContent = 'a';
        const b = _createElement('span');
        b.textContent = 'b';
        return _createFragment([a, b]);
      },
      () => {
        const el = _createElement('em');
        el.textContent = 'off';
        return el;
      },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('ab');

    setOn(false);
    flushSync();
    expect(container.textContent).toBe('off');

    setOn(true);
    flushSync();
    expect(container.textContent).toBe('ab');
  });

  it('show() unwraps single-child fragments and tolerates empty fragments', () => {
    const [state, setState] = signal<'one' | 'empty'>('one');
    const container = _createElement('div');

    const node = show(
      () => state() === 'one',
      () => {
        const el = _createElement('span');
        el.textContent = 'one';
        return _createFragment([el]);
      },
      () => _createFragment([]),
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('one');
    // Single-child fragment unwraps — no wrapper element in the DOM.
    expect(container.querySelector('mkt-slot')).toBeNull();

    setState('empty');
    flushSync();
    expect(container.textContent).toBe('');

    setState('one');
    flushSync();
    expect(container.textContent).toBe('one');
  });

  it('switchMatch() swaps multi-root fragment cases', () => {
    const [status, setStatus] = signal<'a' | 'b'>('a');
    const container = _createElement('div');

    const node = switchMatch(
      () => status(),
      {
        a: () => {
          const x = _createElement('i');
          x.textContent = '1';
          const y = _createElement('i');
          y.textContent = '2';
          return _createFragment([x, y]);
        },
        b: () => {
          const el = _createElement('b');
          el.textContent = 'solo';
          return el;
        },
      },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('12');

    setStatus('b');
    flushSync();
    expect(container.textContent).toBe('solo');

    setStatus('a');
    flushSync();
    expect(container.textContent).toBe('12');
  });

  it('each() reconciles rows whose render returns a fragment', () => {
    const [list, setList] = signal(['a', 'b', 'c']);
    const container = _createElement('div');

    const node = each(
      () => list(),
      (item) => {
        const dt = _createElement('span');
        dt.textContent = item;
        const dd = _createElement('span');
        dd.textContent = item.toUpperCase();
        return _createFragment([dt, dd]);
      },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('aAbBcC');

    setList(['c', 'a']);
    flushSync();
    expect(container.textContent).toBe('cCaA');

    setList([]);
    flushSync();
    expect(container.textContent).toBe('');
  });
});

describe('each() options as third argument', () => {
  it('accepts options without a fallback', () => {
    type Row = { id: number; label: string };
    const [rows, setRows] = signal<Row[]>([
      { id: 1, label: 'one' },
      { id: 2, label: 'two' },
    ]);
    const created: number[] = [];
    const container = _createElement('div');

    const node = each(
      () => rows(),
      (row) => {
        created.push(row.id);
        const el = _createElement('span');
        el.textContent = row.label;
        return el;
      },
      { key: (row) => row.id },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('onetwo');
    expect(created).toEqual([1, 2]);

    // Fresh objects, same ids — keyed rows are reused, not recreated.
    setRows([
      { id: 2, label: 'two' },
      { id: 1, label: 'one' },
    ]);
    flushSync();
    expect(container.textContent).toBe('twoone');
    expect(created).toEqual([1, 2]);
  });

  it('still accepts a fallback plus options as the fourth argument', () => {
    const [list, setList] = signal<{ id: number }[]>([]);
    const container = _createElement('div');

    const node = each(
      () => list(),
      (item) => {
        const el = _createElement('span');
        el.textContent = String(item.id);
        return el;
      },
      () => {
        const el = _createElement('em');
        el.textContent = 'empty';
        return el;
      },
      { key: (item) => item.id },
    );
    container.appendChild(node);
    flushSync();
    expect(container.textContent).toBe('empty');

    setList([{ id: 7 }]);
    flushSync();
    expect(container.textContent).toBe('7');
  });

  it('show() accepts options as 3rd argument when no fallback is passed', () => {
    const container = _createElement('div');
    const [open, setOpen] = signal(true);
    let mounts = 0;
    const node = show(
      open,
      () => {
        mounts++;
        const el = _createElement('span');
        el.textContent = 'kept';
        return el;
      },
      { keepAlive: true },
    );
    container.appendChild(node);
    flushSync();
    expect(mounts).toBe(1);

    setOpen(false);
    flushSync();
    setOpen(true);
    flushSync();
    expect(mounts).toBe(1);
    expect(container.textContent).toBe('kept');
  });

  it('createContext(undefined) returns undefined in inject() and inject() supports a fallback', () => {
    const OptionalCtx = createContext<string | undefined>(undefined);
    const RequiredCtx = createContext<string>();

    expect(inject(OptionalCtx)).toBeUndefined();
    expect(inject(RequiredCtx, 'fallback')).toBe('fallback');
    expect(() => inject(RequiredCtx)).toThrow();
  });

  it('each() with reactive: true reuses keyed DOM nodes and updates item signals in place', () => {
    const container = _createElement('ul');
    const [rows, setRows] = signal([
      { id: 1, label: 'Alpha', value: 10 },
      { id: 2, label: 'Beta', value: 20 },
    ]);
    let mounts = 0;
    const node = each(
      rows,
      (row) => {
        mounts++;
        const li = _createElement('li');
        _insert(li, () => `${row().label}:${row().value}`);
        return li;
      },
      { key: (r) => r.id, reactive: true },
    );
    container.appendChild(node);
    flushSync();

    const firstLi = container.children[0];
    const secondLi = container.children[1];
    expect(mounts).toBe(2);
    expect(container.textContent).toBe('Alpha:10Beta:20');

    // Immutable edit + reorder: same DOM nodes, updated text, zero remounts.
    setRows([
      { id: 2, label: 'Beta', value: 25 },
      { id: 1, label: 'Alpha', value: 15 },
    ]);
    flushSync();
    expect(mounts).toBe(2);
    expect(container.children[0]).toBe(secondLi);
    expect(container.children[1]).toBe(firstLi);
    expect(container.textContent).toBe('Beta:25Alpha:15');
  });

  it('each() supports index-keyed reuse with reactive: true and full 0-reused replacement', () => {
    const container = _createElement('ul');
    const [rows, setRows] = signal([
      { id: 1, label: 'A' },
      { id: 2, label: 'B' },
    ]);
    let mounts = 0;
    const node = each(
      rows,
      (row) => {
        mounts++;
        const li = _createElement('li');
        _insert(li, () => row().label);
        return li;
      },
      { key: (_r, i) => i, reactive: true },
    );
    container.appendChild(node);
    flushSync();

    const firstLi = container.children[0];
    expect(mounts).toBe(2);
    expect(container.textContent).toBe('AB');

    // Completely different items (e.g. next page) reuse both DOM nodes in place.
    setRows([
      { id: 3, label: 'C' },
      { id: 4, label: 'D' },
    ]);
    flushSync();
    expect(mounts).toBe(2);
    expect(container.children[0]).toBe(firstLi);
    expect(container.textContent).toBe('CD');

    // Non-reactive 0-reused replacement swaps cleanly.
    const container2 = _createElement('ul');
    const [ids, setIds] = signal([{ id: 1 }, { id: 2 }, { id: 3 }]);
    container2.appendChild(
      each(
        ids,
        (item) => {
          const li = _createElement('li');
          li.textContent = String(item.id);
          return li;
        },
        { key: (item) => item.id },
      ),
    );
    flushSync();
    expect(container2.textContent).toBe('123');

    setIds([{ id: 4 }, { id: 5 }]);
    flushSync();
    expect(container2.textContent).toBe('45');
  });
});
