import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';
import { Callout } from '../../components/Callout';

export const nav = { title: 'JSX & compiler', section: 'Core Concepts', order: 3 };

const outputModel = await highlight(
  `<button class="counter" onClick={() => setCount(count() + 1)}>
  {count()}
</button>

// Compiles conceptually to:
const _tmpl = _template('<button class="counter"></button>');
const _el = _tmpl.cloneNode(true);
_delegate(_el, 'click', () => setCount(count() + 1));
renderEffect(() => _el.textContent = count());`,
  'tsx',
);

const attributeOrder = await highlight(
  `// \`class\` is always "field". \`rest\` can replace the placeholder.
<input placeholder="Search" {...rest} class="field" />`,
  'tsx',
);

export default function Compiler() {
  useMeta({
    title: 'JSX & compiler - Mikata',
    description: 'How Mikata compiles JSX to direct DOM operations.',
  });

  return (
    <article>
      <h1>JSX &amp; compiler</h1>
      <p>
        Mikata JSX is compiled by <code>@mikata/compiler</code> before the
        browser sees it. Static markup becomes cached DOM templates. Dynamic
        expressions become small reactive bindings that update the exact node,
        attribute, or event listener that needs work.
      </p>

      <Callout variant="note" title="Looking for Vite or TypeScript configuration?">
        <p>
          Plugin setup, <code>tsconfig.json</code> options, HMR boundaries, and
          troubleshooting live in <Link to="/tooling/compiler">Vite compiler</Link>.
        </p>
      </Callout>

      <h2>Output model</h2>
      <p>
        The compiler does not emit virtual DOM calls. Native elements compile
        to templates, components compile to component factories, and reactive
        expressions are wrapped in <code>renderEffect</code>.
      </p>
      <CodeBlock html={outputModel} />

      <h2>Supported JSX shape</h2>
      <ul>
        <li>Lowercase tags create DOM elements.</li>
        <li>Uppercase tags call components.</li>
        <li>Fragments compile to document fragments.</li>
        <li>Event props such as <code>onClick</code> attach native listeners.</li>
        <li>
          <code>class</code> accepts strings, arrays, and object maps.{' '}
          <code>style</code> accepts strings or objects.
        </li>
        <li>
          SVG attributes work under their own names and in camel case:{' '}
          <code>stroke-width</code> or <code>strokeWidth</code>.
        </li>
        <li>Spread props are supported and stay reactive through getters.</li>
      </ul>

      <h2>Attributes</h2>
      <p>
        When an element gets the same attribute more than once, the last one in
        the source wins, as it does for the props of a component. This also
        holds when a spread changes later. If the spread no longer has an
        attribute, the one before it counts again.
      </p>
      <CodeBlock html={attributeOrder} />
      <p>
        <code>class</code> and <code>style</code> are replaced as a whole, not
        merged. Event handlers and refs do not replace each other: all of them
        run.
      </p>
      <p>
        <code>undefined</code> and <code>null</code> leave an attribute out, and
        empty the <code>value</code> of an input. What a boolean does depends on
        the attribute:
      </p>
      <ul>
        <li>
          <code>aria-*</code> attributes get the text <code>"true"</code> or{' '}
          <code>"false"</code>, as ARIA requires. Select them with{' '}
          <code>[aria-pressed="true"]</code>. <code>draggable</code>,{' '}
          <code>spellcheck</code>, and <code>contenteditable</code> get them too.
        </li>
        <li>
          <code>data-*</code> attributes are present for <code>true</code> and
          absent for <code>false</code>. Select them with{' '}
          <code>[data-active]</code>.
        </li>
        <li>
          HTML attributes such as <code>disabled</code> and <code>hidden</code>{' '}
          are also present or absent.
        </li>
      </ul>

      <h2>Limitations</h2>
      <ul>
        <li>Namespaced JSX names are not supported.</li>
        <li>
          <code>&lt;a&gt;</code>, <code>&lt;title&gt;</code>,{' '}
          <code>&lt;style&gt;</code>, and <code>&lt;script&gt;</code> exist in
          both HTML and SVG. The compiler makes them SVG when an{' '}
          <code>&lt;svg&gt;</code> or an SVG shape in the same component shows
          that they are. Otherwise, for example in a link component that only
          renders <code>props.children</code>, add{' '}
          <code>xmlns="http://www.w3.org/2000/svg"</code>.
        </li>
        <li>Component functions should return one DOM node or fragment.</li>
        <li>Component bodies are setup code; put changing reads in JSX or effects.</li>
        <li>Compiler output is an implementation detail, not a public API.</li>
      </ul>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/core/runtime">Components &amp; JSX</Link> covers runtime
          semantics.
        </li>
        <li>
          <Link to="/tooling/compiler">Vite compiler</Link> covers Vite plugin
          options, TypeScript settings, and HMR.
        </li>
      </ul>
    </article>
  );
}
