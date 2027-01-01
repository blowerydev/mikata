import { describe, it, expect } from 'vitest';
import { transformSync } from '@babel/core';
import { mikataJSXPlugin } from '../src/transform';

function transform(code: string): string {
  const result = transformSync(code, {
    filename: 'test.tsx',
    plugins: [
      ['@babel/plugin-syntax-typescript', { isTSX: true }],
      mikataJSXPlugin,
    ],
  });
  return result?.code ?? '';
}

describe('JSX transform', () => {
  it('keeps optional reads of a list item static', () => {
    const code = (read: string) =>
      transform(`const el = <ul>{each(rows, (row) => <li>{${read}}</li>)}</ul>;`);
    expect(code('row?.label')).not.toContain('renderEffect');
    expect(code('row.label')).not.toContain('renderEffect');
    expect(code('row?.label()')).toContain('renderEffect');
  });

  it.each([
    ['<circle r="1" />', true],
    ['<linearGradient />', true],
    ['<svg><circle /></svg>', false],
    ['<div><svg><circle /></svg></div>', false],
    ['<a><b /></a>', false],
    ['<a><svg /></a>', false],
    // In SVG if it has a shape in it, however that gets there.
    ['<a><circle /></a>', true],
    ['<a><><circle /></></a>', true],
    ['<a>{show(on, () => <circle />)}</a>', true],
    ['<a><Icon><circle /></Icon></a>', true],
    ['<a icon={<circle />} />', false],
    ['<a xmlns="http://www.w3.org/2000/svg" />', true],
    ['<a xmlns="http://www.w3.org/1999/xhtml"><circle /></a>', false],
  ])('tells _template whether %s is parsed in <svg>', (jsx, svg) => {
    const templates = [...transform(`const el = ${jsx};`).matchAll(/_template\(".*"(, true)?(, (false, )?\{[^}]*\})?\)/g)];
    // Outer elements are compiled first.
    expect(templates[0]![1] === ', true').toBe(svg);
  });

  it.each([
    ['<p class="a" title="t" />', ''],
    ['<p class={c()} title="t" tabIndex={n} />', ', false, { 0: "class tabindex" }'],
    ['<p><b>b</b><i><s htmlFor={c()} /></i>{c()}<u {...p} ref={r} onClick={f} /></p>', ', false, { 3: "for", 4: "*" }'],
    ['<circle r={n()} />', ', true, { 0: "r" }'],
    ['<p textContent={n()} />', ''],
  ])('tells _template which attributes of %s are not fixed', (jsx, argument) => {
    const output = transform(`const el = ${jsx};`).replace(/\s+/g, ' ');
    expect(/_template\(".*?>"(.*?)\);/.exec(output)![1]).toBe(argument);
  });

  it.each([
    ['<svg>{ROOT}</svg>', true],
    ['<g>{ROOT}</g>', true],
    ['<svg><a><title>{ROOT}</title></a></svg>', false],
    ['<svg><a>{ROOT}</a></svg>', true],
    ['<svg><Group><>{show(on, () => ROOT)}</></Group></svg>', true],
    ['<svg><Group label={ROOT} /></svg>', true],
    ['<svg onClick={() => open(ROOT)} />', false],
    ['<svg><g {...{ x: ROOT }} /></svg>', false],
    ['<svg><foreignObject>{ROOT}</foreignObject></svg>', false],
    ['<svg><foreignObject><p><svg>{ROOT}</svg></p></foreignObject></svg>', true],
    ['<div>{ROOT}<svg /></div>', false],
    ['<Group>{ROOT}</Group>', false],
  ])('takes the namespace of a link from what is around it in %s', (jsx, svg) => {
    const output = transform(`const el = ${jsx.replace('ROOT', 'f(<a id="root" />)')};`);
    expect(output).toContain(`_template("<a id=\\"root\\"></a>"${svg ? ', true' : ''})`);
  });

  it('emits a module-scope _template for a static element', () => {
    const output = transform(`const el = <div class="container">Hello</div>;`);
    expect(output).toContain('_template(');
    // Static string attr and text bake directly into the template HTML
    // (string-escaped inside the emitted JS source).
    expect(output).toContain('class=\\"container\\"');
    expect(output).toContain('Hello');
    // Per-instantiation: cloneNode(true) off the template.
    expect(output).toContain('.cloneNode(true)');
  });

  it('walks parsed text nodes when literals precede component markers', () => {
    const output = transform(`const el = <p>Read{' '}{2} guides{' '}<Link />{''}<Link /></p>;`);
    expect(output).toContain('Read 2 guides <!><!>');
    expect(output).toContain('.firstChild.nextSibling.nextSibling');
    expect(output).not.toContain('.nextSibling.nextSibling.nextSibling');
  });

  it('delegates bubbling event handlers via _delegate', () => {
    const output = transform(`const el = <button onClick={handler}>Click</button>;`);
    // Bubbling events compile to _delegate so the runtime can share a single
    // document-level listener per event type across the whole tree.
    expect(output).toContain('_delegate');
    expect(output).toContain('"click"');
    expect(output).toContain('handler');
    expect(output).not.toContain('addEventListener');
  });

  it('uses addEventListener for non-bubbling events', () => {
    const output = transform(`const el = <input onFocus={handler} />;`);
    expect(output).toContain('addEventListener');
    expect(output).toContain('"focus"');
  });

  it('wraps dynamic attributes in renderEffect', () => {
    const output = transform(`const el = <div class={active()}>test</div>;`);
    expect(output).toContain('renderEffect');
    expect(output).toContain('_setClass');
    expect(output).toContain('active()');
  });

  it('transforms components with _createComponent', () => {
    const output = transform(`const el = <Counter count={5} />;`);
    expect(output).toContain('_createComponent');
    expect(output).toContain('Counter');
    expect(output).toContain('count');
  });

  it('creates getters for reactive component props', () => {
    const output = transform(`const el = <Counter count={count()} />;`);
    expect(output).toContain('_createComponent');
    expect(output).toContain('get count');
  });

  it('wraps object-literal native attributes when nested values are reactive', () => {
    const output = transform(`const el = <div class={{ active: isActive() }} />;`);
    expect(output).toContain('renderEffect');
    expect(output).toContain('_setClass');
    expect(output).toContain('isActive()');
  });

  it('creates getters for component props with reactive object literals', () => {
    const output = transform(`const el = <Counter options={{ value: count() }} />;`);
    expect(output).toContain('_createComponent');
    expect(output).toMatch(/get\s+options\s*\(\s*\)/);
    expect(output).toContain('count()');
  });

  it('treats object and array literals with only static values as non-reactive', () => {
    const output = transform(`const el = <div class={{ active: true }} data-values={[1, 2]} />;`);
    expect(output).not.toContain('renderEffect');
  });

  it('builds JSX in component props detached, also inside objects and arrays', () => {
    const output = transform(`
      const el = <Panel title={<b>t</b>} items={[{ label: <i>l</i> }]} aside={wrap(<u>a</u>)} render={() => <p>r</p>} />;
    `);
    expect(output).toMatch(/title: _detached\(/);
    expect(output).toMatch(/label: _detached\(/);
    expect(output).toMatch(/wrap\(_detached\(/);
    // A render function runs where the component calls it.
    expect(output).toMatch(/render: \(\) => \(\(\) => \{/);
    expect(output.match(/_detached\(/g)).toHaveLength(3);
  });

  it('places expressions between JSX siblings', () => {
    expect(transform('const el = <Panel>{icon}<b>x</b></Panel>;')).toContain('_placed(icon)');
    expect(transform('const el = <>{icon}<b>x</b></>;')).toContain('_placed(icon)');
    expect(transform('const el = <Panel>{icon}</Panel>;')).not.toContain('_placed');
  });

  it('places text between JSX siblings', () => {
    expect(transform('const el = <Panel>text<b>x</b></Panel>;')).toContain('_placed("text")');
    expect(transform('const el = <>text<b>x</b></>;')).toContain('_placed("text")');
    expect(transform('const el = <Panel>{"a"}{null}<b>x</b></Panel>;')).toMatch(/_placed\("a"\), null/);
    // Components may check for a lone string.
    expect(transform('const el = <Panel>text</Panel>;')).toContain('return "text"');
  });

  it('keeps spaces between text and its siblings', () => {
    const texts = (jsx: string) =>
      [...transform(`const el = ${jsx};`).matchAll(/_placed\((".*?")\)/g)].map((match) => JSON.parse(match[1]!));
    expect(texts('<Panel>Hi {name()}, <b>x</b> end</Panel>')).toEqual(['Hi ', ', ', ' end']);
    expect(texts('<>Hi {name()}, <b>x</b> end</>')).toEqual(['Hi ', ', ', ' end']);
    expect(texts('<Panel>{first} {last}</Panel>')).toEqual([' ']);
    expect(transform('const el = <Panel>{a}&nbsp;{b}</Panel>;')).toContain('_placed("\\xA0")');
    // Line breaks and indentation are layout of the source.
    expect(texts('<Panel>\n  Hi\n  {name()}\n  <b>x</b>\n  a\n  b\n</Panel>')).toEqual(['Hi', 'a b']);
    expect(texts('<>\n  <i>a</i>\n  <b>x</b>\n</>')).toEqual([]);
  });

  it('drops spaces around all children of a component, so that one child stays one', () => {
    expect(transform('const el = <Panel> text </Panel>;')).toContain('return "text"');
    expect(transform('const el = <Panel> {icon} </Panel>;')).toContain('return icon');
    expect(transform('const el = <Panel>{/* a */} {icon} {/* b */}</Panel>;')).toContain('return icon');
    // A fragment may stand next to text.
    expect(transform('const el = <>a<> b</></>;')).toContain('_placed(" b")');
  });

  it('creates string-literal getters for dashed reactive component props', () => {
    // Without the dashed-key getter, `aria-label={signal()}` snapshots
    // the value once at setup time and never sees subsequent updates.
    const output = transform(
      `const el = <Field aria-label={label()} data-id={id()} />;`,
    );
    expect(output).toContain('_createComponent');
    // Babel emits string-literal getters as `get "aria-label"() { ... }`
    expect(output).toMatch(/get\s+"aria-label"\s*\(\s*\)/);
    expect(output).toMatch(/get\s+"data-id"\s*\(\s*\)/);
    // The getter body still references the reactive call expression.
    expect(output).toContain('label()');
    expect(output).toContain('id()');
  });

  it('mixes identifier and dashed reactive props on the same component', () => {
    const output = transform(
      `const el = <Field count={count()} aria-label={label()} static="x" />;`,
    );
    // Identifier prop: bare-identifier getter.
    expect(output).toMatch(/get\s+count\s*\(\s*\)/);
    // Dashed prop: string-literal getter.
    expect(output).toMatch(/get\s+"aria-label"\s*\(\s*\)/);
    // Non-reactive static value stays an eager property.
    expect(output).toContain('static: "x"');
  });

  it('adds runtime imports', () => {
    const output = transform(`const el = <div>Hello</div>;`);
    expect(output).toContain(`from "@mikata/runtime"`);
    expect(output).toContain('_template');
  });

  it('inlines static element children into the template HTML', () => {
    const output = transform(`const el = <ul><li>One</li><li>Two</li></ul>;`);
    // Whole subtree bakes into one template — no per-child createElement.
    expect(output).toContain('<ul><li>One</li><li>Two</li></ul>');
    expect(output).not.toContain('appendChild');
  });

  it('bakes a text-node placeholder for only-child dynamic text', () => {
    // `<el>{expr}</el>` skips _insert / createTextNode / appendChild by
    // emitting a whitespace Text into the template and writing its `.data`.
    // Only for expressions that can't produce a node; the rest go through
    // `_insert`, which has a fast path for text.
    const output = transform('const el = <span>{`${count} items`}</span>;');
    expect(output).toContain('<span> </span>');
    expect(output).toMatch(/\.data\s*=/);
    expect(output).not.toContain('_insert');
  });

  it('handles fragments', () => {
    const output = transform(`const el = <><span>A</span><span>B</span></>;`);
    expect(output).toContain('_createFragment');
  });

  it('bakes static props into the template without renderEffect', () => {
    const output = transform(`const el = <div id="main">test</div>;`);
    expect(output).toContain('id=\\"main\\"');
    expect(output).not.toContain('renderEffect');
    expect(output).not.toContain('_setProp');
  });

  it('emits anchor markers for dynamic children with siblings', () => {
    const output = transform(
      `const el = <p>Count: {count()} | Doubled: {doubled()}</p>;`
    );
    // Both dynamic slots have sibling content (static text and each other),
    // so each gets a `<!>` marker in the template HTML and a marker arg in
    // its `_insert(...)` call. The marker-less optimisation only fires for
    // sole-child dynamics where the hydration cursor at parent.childNodes[0]
    // naturally lands on the SSR slot.
    expect(output).toContain('<!>');
    expect(output).toMatch(/_insert\([^,]+,\s*\(\)\s*=>\s*count\(\),\s*_el/);
    expect(output).toMatch(/_insert\([^,]+,\s*\(\)\s*=>\s*doubled\(\),\s*_el/);
  });

  it('tells `_insert` which slot is the last child', () => {
    const output = transform(`const el = <p>{a()}<b />{c()}</p>;`);
    expect(output).toMatch(/=>\s*a\(\),\s*_el\$\d+\)/);
    expect(output).toMatch(/=>\s*c\(\),\s*_el\$\d+,\s*true\)/);
    expect(transform(`const el = <p>{a()}<b /></p>;`)).not.toContain(', true)');
  });

  it('preserves inline whitespace in JSX text', () => {
    const output = transform(
      `const el = <p>Count: {count()} done</p>;`
    );
    // Trailing space after "Count:" and surrounding spaces around "done" must
    // survive inside the template HTML so rendered text doesn't squash.
    expect(output).toContain('Count: ');
    expect(output).toContain(' done');
  });

  it('walks via firstChild / nextSibling for wired descendants', () => {
    const output = transform(
      `const el = <div><span>static</span><a onClick={h}>click</a></div>;`
    );
    // Only the <a> needs wiring; walker reaches it via firstChild.nextSibling.
    expect(output).toContain('firstChild');
    expect(output).toContain('nextSibling');
    expect(output).toContain('_delegate');
  });

  it('builds JSX in an array or a constant condition when it is inserted', () => {
    const output = transform(
      `const el = <div>{[<A />, <b />]}{off ? <A /> : null}{["x"]}{() => <A />}</div>;`,
    );
    expect(output).toMatch(/_insert\(_el, \(\) => \[_createComponent\(A/);
    expect(output).toMatch(/_insert\(_el, \(\) => off \? _createComponent\(A/);
    expect(output).toMatch(/_insert\(_el, \["x"\]/);
    expect(output).toMatch(/_insert\(_el, \(\) => _createComponent\(A/);
  });

  it('places the items of an array that is inserted, but not of one used as data', () => {
    const items = (jsx: string) => transform(`const el = ${jsx};`).match(/_placed\([^()]*\)/g) ?? [];
    expect(items('<p>{["a", show(on, a)]}</p>')).toEqual(['_placed("a")']);
    expect(transform('const el = <p>{["a", show(on, a)]}</p>;')).toContain('_placed(show(on, a))');
    expect(items('<p>{off ? null : ["a", <A />]}</p>')).toEqual(['_placed("a")']);
    expect(items('<p>{off && (["a", <A />])}</p>')).toEqual(['_placed("a")']);
    expect(items('<p>{["a", ["b", <A />]]}</p>')).toEqual(['_placed("a")', '_placed("b")']);
    expect(items('<p>{xs.map((x) => [x, <A />])}</p>')).toEqual(['_placed(x)']);
    expect(items('<p>{xs.map((x) => { return [x, <A />]; })}</p>')).toEqual(['_placed(x)']);
    expect(items('<Panel>{["a", <A />]}</Panel>')).toEqual(['_placed("a")']);
    expect(items('<p>{["a"]}</p>')).toEqual([]);
    expect(transform('const el = <p>{["a", "b"]}</p>;')).toMatch(/_insert\(_el, \["a", "b"\]\)/);
    expect(items('<p>{each(() => ["a", "b"], row)}</p>')).toEqual([]);
    expect(items('<p>{["a", "b"].map((x) => <A x={x} />)}</p>')).toEqual([]);
    expect(items('<p>{["a", "b"].includes(x) ? 1 : 2}</p>')).toEqual([]);
    expect(items('<Panel tags={["a", "b"]} />')).toEqual([]);
  });

  it.each(['title', 'textarea', 'style', 'script'])('puts no markers in the template of <%s>', (tag) => {
    const output = transform(`const el = <${tag}>Count: {n()} {name}<A /></${tag}>;`);
    expect(output).toContain(`_template("<${tag}></${tag}>")`);
    expect(output).toMatch(
      /_insertText\(_el, \["Count: ", \(\) => n\(\), " ", name, \(\) => _createComponent\(A, \{\}\)\]\)/,
    );
  });

  it('captures sibling slot refs before inserting inline component children', () => {
    const output = transform(
      `const el = <p>Start <Link to="/a">A</Link>, then <Link to="/b">B</Link>.</p>;`,
    );
    const firstInsert = output.indexOf('_insertNode(');
    const secondSlotRef = output.indexOf('firstChild.nextSibling.nextSibling.nextSibling');

    expect(firstInsert).toBeGreaterThan(-1);
    expect(secondSlotRef).toBeGreaterThan(-1);
    expect(secondSlotRef).toBeLessThan(firstInsert);
  });

  it('tells which component or expression is the last child', () => {
    const inserts = (jsx: string) => [...transform(`const el = ${jsx};`).matchAll(/_el\$\d+(, true)?\);/g)].map(([, last]) => !!last);
    expect(inserts('<p><A /><B /></p>')).toEqual([false, true]);
    expect(inserts('<p>{n()}{m()}</p>')).toEqual([false, true]);
    expect(inserts('<p><A />text</p>')).toEqual([false]);
  });

  it('auto-labels signal() with its destructured name', () => {
    const output = transform(`const [count, setCount] = signal(0);`);
    expect(output).toContain('signal(0, "count")');
  });

  it('auto-labels computed() with its binding name', () => {
    const output = transform(`const doubled = computed(() => count() * 2);`);
    expect(output).toContain('"doubled"');
  });

  it('does not re-label signal() when a label is already provided', () => {
    const output = transform(`const [count, setCount] = signal(0, "explicit");`);
    expect(output).toContain('"explicit"');
    expect(output).not.toContain('"count"');
  });

  it('does not re-label computed() when a label is already provided', () => {
    const output = transform(`const doubled = computed(() => count() * 2, "dbl");`);
    expect(output).toContain('"dbl"');
    expect(output).not.toContain('"doubled"');
  });

  it('treats property reads on each() callback params as non-reactive', () => {
    const output = transform(
      `const list = each(data, row => <td>{row.id}</td>);`
    );
    // `row.id` on a loop-param → plain data, no renderEffect wrap around
    // the text-bake assignment.
    expect(output).toContain('.data = row.id ?? ""');
    expect(output).not.toContain('renderEffect(() => {\n  _el$1.data = row.id');
  });

  it('keeps call expressions reactive even on loop params', () => {
    const output = transform(
      `const list = each(data, row => <td>{row.label()}</td>);`
    );
    expect(output).toContain('renderEffect');
    expect(output).toContain('row.label()');
  });

  it('marks fully static show branches as static automatically', () => {
    const output = transform(
      `import { show } from '@mikata/runtime';
const node = show(open, () => <strong>Expanded</strong>, () => <em>Collapsed</em>);`,
    );
    expect(output).toContain('static: true');
  });

  it('marks public mikata show imports as static automatically', () => {
    const output = transform(
      `import { show } from 'mikata';
const node = show(open, () => <strong>Expanded</strong>, () => <em>Collapsed</em>);`,
    );
    expect(output).toContain('static: true');
  });

  it('keeps no-fallback static show calls on the options argument slot', () => {
    const output = transform(
      `import { show } from '@mikata/runtime';
const node = show(open, () => <strong>Expanded</strong>);`,
    );
    expect(output).toMatch(/show\(open,[\s\S]*undefined,\s*\{\s*static: true\s*\}/);
  });

  it('does not mark dynamic show branches as static', () => {
    const output = transform(
      `import { show } from '@mikata/runtime';
const node = show(open, () => <strong>{label()}</strong>, () => <em>Collapsed</em>);`,
    );
    expect(output).not.toContain('static: true');
  });

  it('does not mark component show branches as static', () => {
    const output = transform(
      `import { show } from '@mikata/runtime';
const node = show(open, () => <Panel />, () => <em>Collapsed</em>);`,
    );
    expect(output).not.toContain('static: true');
  });

  it('does not rewrite local show functions', () => {
    const output = transform(
      `function show(a, b, c) { return b(); }
const node = show(open, () => <strong>Expanded</strong>, () => <em>Collapsed</em>);`,
    );
    expect(output).not.toContain('static: true');
  });

  it('does not rewrite unbound show functions', () => {
    const output = transform(
      `const node = show(open, () => <strong>Expanded</strong>, () => <em>Collapsed</em>);`,
    );
    expect(output).not.toContain('static: true');
  });

  it('leaves component props.x reactive', () => {
    // Component props are getter-backed, so reads stay reactive.
    const output = transform(
      `function Comp(props) { return <td>{props.x}</td>; }`
    );
    expect(output).toContain('_insert(_el, () => props.x)');
  });
});

describe('text-bake skip list', () => {
  // Text-bake writes a single dynamic child's value straight into a
  // text node via `.data = expr`. That's a huge win for primitives but
  // would stringify a Node, an array or a getter, so only expressions
  // that must be text are baked.

  function bakesAsText(code: string): boolean {
    const output = transform(code);
    return output.includes('.data =') && !output.includes('_insert(');
  }

  it.each(['icon', 'props.icon', 'props?.icon', 'item.render()', '!ready', 'a > b', 'true'])(
    'does not bake %s',
    (expr) => {
      expect(bakesAsText(`const el = <p>{${expr}}</p>;`)).toBe(false);
    },
  );

  it.each(['a + b', 'price.toFixed(2)', '`${a}`', '-n', 'typeof x', 'a ? 1 : "b"'])(
    'bakes %s',
    (expr) => {
      expect(bakesAsText(`const el = <p>{${expr}}</p>;`)).toBe(true);
    },
  );

  it('does not bake arrow functions', () => {
    expect(bakesAsText(`const el = <p>{() => count()}</p>;`)).toBe(false);
  });

  it('does not bake array literals', () => {
    expect(bakesAsText(`const el = <p>{[a, b]}</p>;`)).toBe(false);
  });

  it('does not bake array .map / .flatMap / .filter / .flat', () => {
    for (const m of ['map', 'flatMap', 'filter', 'flat']) {
      expect(bakesAsText(`const el = <p>{arr.${m}(x => x)}</p>;`)).toBe(false);
    }
  });

  it('does not bake array .concat / .slice / .sort / .reverse', () => {
    // These preserve element types so a node array stays a node array.
    for (const m of ['concat', 'slice', 'sort', 'reverse']) {
      expect(bakesAsText(`const el = <p>{arr.${m}()}</p>;`)).toBe(false);
    }
  });

  it('does not bake reduce / reduceRight', () => {
    // Accumulator can plausibly be a node list.
    expect(bakesAsText(`const el = <p>{arr.reduce(fn, [])}</p>;`)).toBe(false);
    expect(bakesAsText(`const el = <p>{arr.reduceRight(fn, [])}</p>;`)).toBe(
      false,
    );
  });

  it('does not bake Array.from / Array.of', () => {
    expect(bakesAsText(`const el = <p>{Array.from(set)}</p>;`)).toBe(false);
    expect(bakesAsText(`const el = <p>{Array.of(a, b)}</p>;`)).toBe(false);
  });

  it('does not bake conditional expressions with a node branch', () => {
    // `loading ? <Spinner/> : count` — text-bake would stringify the
    // spinner when `loading` is true.
    expect(
      bakesAsText(`const el = <p>{loading ? <span/> : count()}</p>;`),
    ).toBe(false);
  });

  it('bakes conditional expressions with only literal-primitive branches', () => {
    expect(
      bakesAsText(`const el = <p>{loading ? 'wait' : 'ready'}</p>;`),
    ).toBe(true);
  });

  it('does not bake bare-identifier call expressions (return type unknown)', () => {
    // `routeOutlet()`, `render()`, `useSomething()` — the compiler cannot
    // prove the return is a primitive, and stringifying a Node to `.data`
    // produces "[object HTMLElement]" garbage. Route these through
    // `_insert` which has a text-to-text fast path for the common case
    // where the return really is a primitive.
    expect(bakesAsText(`const el = <div>{routeOutlet()}</div>;`)).toBe(false);
    expect(bakesAsText(`const el = <p>{count()}</p>;`)).toBe(false);
  });

  it('bakes well-known primitive coercion calls', () => {
    // Explicit coercions we can trust to return primitives.
    expect(bakesAsText(`const el = <p>{String(count)}</p>;`)).toBe(true);
    expect(bakesAsText(`const el = <p>{Number(input)}</p>;`)).toBe(true);
  });

  it('does not bake logical || with a node branch', () => {
    expect(bakesAsText(`const el = <p>{name || <Default/>}</p>;`)).toBe(false);
  });

  it('does not bake logical ?? with a node branch', () => {
    expect(bakesAsText(`const el = <p>{value ?? <Fallback/>}</p>;`)).toBe(
      false,
    );
  });

  it('does not bake bare JSX expressions', () => {
    expect(bakesAsText(`const el = <p>{<span>hi</span>}</p>;`)).toBe(false);
  });

  it('does not bake node-returning helper calls (show, each, switchMatch, Dynamic)', () => {
    for (const helper of ['show', 'each', 'switchMatch', 'Dynamic']) {
      expect(bakesAsText(`const el = <p>{${helper}(a, b)}</p>;`)).toBe(false);
    }
  });

  it('unwraps TS type assertions before classifying', () => {
    // `arr.map(...) as Node[]` should still trip the skip list.
    expect(
      bakesAsText(`const el = <p>{arr.map(x => x) as unknown}</p>;`),
    ).toBe(false);
    expect(
      bakesAsText(`const el = <p>{(<span/>)!}</p>;`),
    ).toBe(false);
  });

  it('bakes list item reads, except children and arrays', () => {
    const code = (read: string) =>
      `const el = each(rows, (row) => <li>{${read}}</li>);`;
    expect(bakesAsText(code('row.name'))).toBe(true);
    expect(bakesAsText(code('row.name()'))).toBe(true);
    expect(bakesAsText(code('row.children'))).toBe(false);
    expect(bakesAsText(code('row.tags.map(render)'))).toBe(false);
  });
});

describe('literal attributes with a DOM name', () => {
  it.each([
    ['<p className="a b" />', '<p class=\\"a b\\"></p>'],
    ['<label htmlFor="x" />', '<label for=\\"x\\"></label>'],
    ['<input defaultValue="x" defaultChecked />', '<input value=\\"x\\" checked>'],
    ['<form acceptCharset="utf-8" />', '<form accept-charset=\\"utf-8\\"></form>'],
  ])('bakes %s under its HTML name', (jsx, html) => {
    expect(transform(`const el = ${jsx};`)).toContain(`_template("${html}")`);
  });

  it.each([
    ['<div innerHTML="<b>x</b>" />', '"innerHTML", "<b>x</b>"'],
    ['<div textContent="x" />', '"textContent", "x"'],
    ['<input indeterminate />', '"indeterminate", true'],
    ['<textarea value="x" />', '"value", "x"'],
    ['<select value="b"><option>a</option><option>b</option></select>', '"value", "b"'],
  ])('sets %s as a property', (jsx, args) => {
    const output = transform(`const el = ${jsx};`);
    expect(output).toMatch(/_setProp\(\w[\w$]*, /);
    expect(output).toContain(`${args})`);
  });

  it('sets the value of a select when its options are there', () => {
    const output = transform('const el = <select value={v()}>{list().map((x) => <option>{x}</option>)}</select>;');
    expect(output.indexOf('_insert(')).toBeGreaterThan(0);
    expect(output.indexOf('"value", v()')).toBeGreaterThan(output.indexOf('_insert('));
  });

  it('keeps the value of a select only if its options can change', () => {
    const keeps = (jsx: string) => transform(`const el = ${jsx};`).includes('_keepSelected(_el)');
    expect(keeps('<select value={v()}>{list()}</select>')).toBe(true);
    expect(keeps('<select {...rest}><optgroup>{list()}</optgroup></select>')).toBe(true);
    expect(keeps('<select value={v()}><option>a</option></select>')).toBe(false);
    expect(keeps('<select name="n">{list()}</select>')).toBe(false);
  });

  it('keeps CSS in a <style> element unescaped', () => {
    expect(transform(`const el = <style>{"a > b {}"}</style>;`)).toContain('<style>a > b {}</style>');
  });
});

describe('SVG attributes with a JSX name', () => {
  it('are written under their real names, and only spreads need the runtime for it', () => {
    const output = transform(
      `const el = <svg strokeWidth="2" viewBox="0 0 1 1"><path fillRule={rule()} {...rest} /></svg>;`,
    );
    expect(output).toContain('<svg stroke-width=\\"2\\" viewBox=\\"0 0 1 1\\">');
    expect(output).toMatch(/_spreads\([\w$]+, \(\) => \[\{\s*"fill-rule": rule\(\)\s*\}, rest\], true\)/);
  });

  it('are left alone on HTML and custom elements', () => {
    const output = transform(`const el = <my-icon strokeWidth="2" clipPath={path()} {...rest} />;`);
    expect(output).toContain('<my-icon strokeWidth=\\"2\\">');
    expect(output).toMatch(/_spreads\([\w$]+, \(\) => \[\{\s*"clipPath": path\(\)\s*\}, rest\], false, "", \{\s*"strokeWidth": "2"\s*\}\)/);
  });
});

describe('element spread ordering', () => {
  const compact = (jsx: string) => transform(`const el = ${jsx};`).replace(/\s+/g, ' ');

  it('bakes attributes before a spread, which needs them if it drops its own', () => {
    const output = compact('<p class="a" {...rest} />');
    expect(output).toContain('_template("<p class=\\"a\\"></p>"');
    expect(output).toContain('_spread(_el, () => rest, false, "", { "class": "a" });');
    expect(compact('<p {...rest} />')).toContain('_spread(_el, () => rest);');
  });

  it('bakes attributes after a spread, and has the spread leave them out', () => {
    const output = compact('<input {...rest} className="a" tabIndex={1} value="b" hidden={false} />');
    expect(output).toContain('<input class=\\"a\\" tabIndex=\\"1\\" value=\\"b\\">');
    expect(output).toContain('_spread(_el, () => rest, false, "class tabindex value defaultvalue hidden");');
  });

  it('keeps dynamic attributes after a spread in their own effects', () => {
    const output = compact('<p {...rest} title={t()} id={id} onClick={f} />');
    expect(output).toContain('_spread(_el, () => rest, false, "title id");');
    expect(output).toContain('_setProp(_el, "title", t());');
    expect(output).toContain('_setProp(_el, "id", id);');
  });

  it('sets what is between two spreads together with them', () => {
    const output = compact('<p {...a} title="t" id={id()} ref={r} {...b} class="c" />');
    expect(output).toContain('_spreads(_el, () => [a, { "title": "t", "id": id() }, b], false, "class");');
    expect(output).toContain('_ref(_el, r);');
  });
});

it('bakes some booleans as words', () => {
  expect(transform('const el = <p draggable spellcheck={false} contentEditable={true} />;'))
    .toContain('<p draggable=\\"true\\" spellcheck=\\"false\\" contentEditable=\\"true\\">');
  const output = transform('const el = <p aria-busy aria-live={false} aria-level={2} data-a data-b={false} hidden />;');
  expect(output).toContain('<p aria-busy=\\"true\\" aria-live=\\"false\\" aria-level=\\"2\\" data-a hidden>');
});

describe('imports', () => {
  it('imports renderEffect only when the output uses it', () => {
    const output = transform(`const el = <div><Child /><i>{a()}</i></div>;`);
    expect(output).toContain('_insert');
    expect(output).not.toContain('renderEffect');
  });
});

describe('component spread ordering', () => {
  it('preserves left-to-right precedence across explicit props and spreads', () => {
    const output = transform(`const el = <Button variant="primary" {...overrides} disabled />;`);
    expect(output).toContain('_mergeProps({');
    const idxVariant = output.indexOf('variant: "primary"');
    const idxOverrides = output.indexOf('overrides');
    const idxDisabled = output.indexOf('disabled: true');
    expect(idxVariant).toBeGreaterThan(-1);
    expect(idxOverrides).toBeGreaterThan(idxVariant);
    expect(idxDisabled).toBeGreaterThan(idxOverrides);
  });
});

describe('SSR string-emitter target (generate: "ssr")', () => {
  function transformSSR(code: string): string {
    const result = transformSync(code, {
      filename: 'test.tsx',
      plugins: [
        ['@babel/plugin-syntax-typescript', { isTSX: true }],
        [mikataJSXPlugin, { generate: 'ssr', labels: false }],
      ],
    });
    return result?.code ?? '';
  }

  it('keeps the order of the source for the attributes of an element with a spread', () => {
    const output = transformSSR('const el = <p class="a" {...a} id={id()} {...b} hidden={false} />;').replace(/\s+/g, ' ');
    expect(output).toContain('_ssrAttrs(false, { "class": "a" }, a, { "id": id() }, b, { "hidden": false })');
  });

  it('marks the options that a select has as its value', () => {
    expect(transformSSR('const el = <select id="s" value={v()}><option>a</option></select>;').replace(/\s+/g, ' '))
      .toContain('<select id="s"${_ssrSelect("<option>a</option>", { "value": v() })}</select>');
  });

  it('writes the value of a textarea as its text', () => {
    const code = (jsx: string) => transformSSR(`const el = ${jsx};`).replace(/\s+/g, ' ');
    expect(code('<textarea rows={2} value={v()} />')).toContain('<textarea rows="2"${_ssrTextarea("", { "value": v() })}</textarea>');
    expect(code('<textarea {...rest}>{v()}</textarea>')).toMatch(/_ssrTextarea\(`\$\{_ssr\w+\(v\(\)\)\}`, rest\)/);
    expect(code('<textarea rows={2}>fixed</textarea>')).toContain('<textarea rows=\\"2\\">fixed</textarea>');
  });

  it('bakes static nested trees into a single _ssr string without _template or runtime imports', () => {
    const output = transformSSR(
      `const el = <article class="card"><h1>Hello</h1><p>Static body</p></article>;`,
    );
    expect(output).toContain('from "@mikata/server"');
    expect(output).not.toContain('@mikata/runtime');
    expect(output).not.toContain('_template');
    expect(output).toContain('_ssr("<article class=\\"card\\"><h1>Hello</h1><p>Static body</p></article>")');
  });

  it('drops event handlers and refs, and emits specialized attribute and child helpers', () => {
    const output = transformSSR(
      `const el = <button ref={btnRef} onClick={handle} class={cls()} style={st()} data-id={id}>{name()}</button>;`,
    );
    expect(output).not.toContain('handle');
    expect(output).not.toContain('btnRef');
    expect(output).not.toContain('renderEffect');
    expect(output).toContain('_ssrClass(cls())');
    expect(output).toContain('_ssrStyle(st())');
    expect(output).toContain('_ssrAttr("data-id", id)');
    expect(output).toContain('_ssrInsert(name())');
  });

  it('writes all attributes of an element with a spread together', () => {
    const output = transformSSR('const el = <p title="t" class={cls()} {...rest} />;');
    expect(output.replace(/\s+/g, ' ')).toContain('_ssrAttrs(false, { "title": "t" }, { "class": cls() }, rest)');
  });

  it('uses _ssrEscape for text-guaranteed expressions and _ssrComponent for components', () => {
    const output = transformSSR(
      `const el = <div><Badge label={title} /><span>{String(count)}</span></div>;`,
    );
    expect(output).toContain('_ssrComponent(Badge,');
    expect(output).toContain('_ssrEscape(String(count))');
  });

  it('marks children with siblings for hydration, and says where a slot cannot be an element', () => {
    const code = (jsx: string) => transformSSR(`const el = ${jsx};`).replace(/^import.*$/gm, '').trim();
    expect(code('<p>{n()}!</p>')).toContain('`<p${_ssrSlots()}>${_ssrSlot(n())}!</p>`');
    expect(code('<p>{n()}</p>')).toContain('`<p>${_ssrInsert(n())}</p>`');
    expect(code('<tbody>{rows()}</tbody>')).toContain('`<tbody${_ssrSlots()}>${_ssrInsert(rows(), "tbody")}</tbody>`');
    expect(code('<svg><g>{a()}{b()}</g></svg>')).toContain('<g${_ssrSlots()}>${_ssrSlot(a(), "svg")}${_ssrSlot(b(), "svg")}</g>');
    expect(code('<title>{a()} - b</title>')).not.toContain('_ssrSlot');
    expect(code('<><i /><b /></>')).toContain('_ssrFragment("<i></i><b></b>")');
    expect(code('<><i /></>')).toContain('_ssr("<i></i>")');
  });
});
