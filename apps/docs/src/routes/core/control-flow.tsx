import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Control flow', section: 'Core Concepts', order: 5 };

const showExample = await highlight(
  `import { show } from 'mikata';

{show(
  () => user(),
  (user) => <Profile user={user} />,
  () => <LoginPrompt />
)}`,
  'tsx',
);

const reactiveShowExample = await highlight(
  `{show(
  () => user(),
  (user) => <input value={user().name} />,
  () => <LoginPrompt />,
  { reactive: true }
)}`,
  'tsx',
);

const staticShowExample = await highlight(
  `import { show } from 'mikata';

{show(
  () => expanded(),
  () => <strong>Expanded content</strong>,
  () => <em>Collapsed content</em>,
  { static: true }
)}`,
  'tsx',
);

const eachExample = await highlight(
  `import { each, signal } from 'mikata';

const [todos, setTodos] = signal([{ id: 1, text: 'Write docs' }]);

<ul>
  {each(
    todos,
    (todo, index) => <li>{index() + 1}. {todo().text}</li>,
    () => <li>No todos yet</li>,
    { key: (todo) => todo.id, reactive: true }
  )}
</ul>`,
  'tsx',
);

const staticEachExample = await highlight(
  `import { each } from 'mikata';

<ul>
  {each(
    () => ['Overview', 'Billing', 'Team'],
    (item) => <li>{item}</li>,
    { static: true }
  )}
</ul>`,
  'tsx',
);

const switchExample = await highlight(
  `import { signal, switchMatch, Dynamic } from 'mikata';

const [status, setStatus] = signal<'idle' | 'loading' | 'error' | 'success'>('idle');

{switchMatch(
  status,
  {
    loading: () => <Spinner />,
    error: () => <ErrorMessage />,
    success: () => <Results />,
    default: () => <Idle />,
  }
)}

<Dynamic component={currentPanel()} title="Settings" />`,
  'tsx',
);

export default function ControlFlow() {
  useMeta({
    title: 'Control flow - Mikata',
    description: 'Use show, each, switchMatch, and Dynamic for reactive branches and lists.',
  });

  return (
    <article>
      <h1>Control flow</h1>
      <p>
        Mikata uses functions for reactive control flow. They return DOM nodes,
        own their own scopes, and dispose effects inside removed branches or
        rows automatically.
      </p>

      <h2>Conditional branches</h2>
      <p>
        <code>show()</code> renders the main branch when the condition is truthy
        and an optional fallback otherwise. The truthy value is passed to the
        render callback for type narrowing.
      </p>
      <p>
        A branch stays mounted while the condition keeps selecting it: a
        boolean condition going from <code>true</code> to <code>true</code>{' '}
        does not rebuild anything. The main branch remounts only when the
        truthy value itself changes (by <code>Object.is</code>), since that
        value is what the render callback received. Signals read while a
        branch is being built are not tracked by <code>show()</code>.
      </p>
      <CodeBlock html={showExample} />
      <p>
        To keep the branch when the value changes, and with it focus, scroll
        position and typed text, pass <code>{'{ reactive: true }'}</code>. The
        render callback then receives a signal, and the branch is rebuilt only
        when the value turns falsy and truthy again.
      </p>
      <CodeBlock html={reactiveShowExample} />
      <p>
        Branches may return fragments: a multi-root branch is wrapped in a
        layout-invisible <code>&lt;mkt-slot&gt;</code> element (
        <code>display: contents</code>) so it can be swapped as one node. Where
        an extra element would hide the content, such as in{' '}
        <code>&lt;select&gt;</code>, <code>&lt;picture&gt;</code>,{' '}
        <code>&lt;details&gt;</code> and SVG, there is no wrapper.
      </p>
      <p>
        Pass <code>{'{ keepAlive: true }'}</code> (as the 3rd argument when no
        fallback is needed, or 4th with a fallback) when you want visited
        branches to stay mounted and toggle visibility instead of remounting.
      </p>
      <p>
        The compiler automatically applies the static branch path for plain
        native JSX branches it can prove are static. Pass{' '}
        <code>{'{ static: true }'}</code> manually only for hot runtime helper
        branches that return plain static DOM with no components, effects, or
        cleanup. Static branches still remount on each swap, but skip branch
        cleanup scopes.
      </p>
      <CodeBlock html={staticShowExample} />

      <h2>Lists</h2>
      <p>
        <code>each()</code> reconciles a reactive list. Options can be the
        third argument when there is no fallback.
      </p>
      <CodeBlock html={eachExample} />
      <p>
        <strong>Choosing a key.</strong> By default rows are keyed by item
        reference: a row is recreated exactly when its item reference changes.
        With selective immutable updates (only the changed item gets a new
        object) this is minimal, and content changes propagate by recreating
        the changed row. But if every update rebuilds every item (a fresh API
        response, a deep clone), every row is recreated - pass{' '}
        <code>options.key</code> (which receives <code>(item, index)</code>) so
        rows survive.
      </p>
      <p>
        <strong>Keyed rows and item updates.</strong> By default, when a key
        matches, the existing row is reused and keeps the item it first
        rendered with. That is enough for items from{' '}
        <code>createStore()</code> or <code>reactive()</code>, which are changed
        in place: <code>{'{todo.text}'}</code> follows them. Destructuring the
        item in the callback reads it only once, so <code>{'({ text }) =>'}</code>{' '}
        does not. When a new object
        arrives for the same key instead, pass{' '}
        <code>{'{ key, reactive: true }'}</code>. The row then receives a
        reactive <code>item()</code> getter that updates it in place.
      </p>
      <p>
        The second argument receives an index signal. Call <code>index()</code>{' '}
        inside JSX when the visible row number should update after moves.
      </p>
      <p>
        Pass <code>{'{ static: true }'}</code> for lists that are mounted once
        and never reconciled. Static lists keep row cleanup scopes, but they do
        not subscribe to the list source or update when it changes.
      </p>
      <CodeBlock html={staticEachExample} />

      <h2>Switches and dynamic components</h2>
      <p>
        <code>switchMatch()</code> swaps one named case at a time.{' '}
        <code>Dynamic</code> is for component identity changes where the current
        component comes from state.
      </p>
      <CodeBlock html={switchExample} />

      <h2>Cleanup behavior</h2>
      <ul>
        <li>Changing a <code>show()</code> branch disposes the old branch scope.</li>
        <li>Removing an <code>each()</code> row disposes effects created by that row.</li>
        <li>Changing a <code>switchMatch()</code> case disposes the old case.</li>
        <li>
          <code>Dynamic</code> disposes the previous component scope when the
          component function changes.
        </li>
      </ul>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/core/context">Context</Link> explains how provided values
          flow through dynamic subtrees.
        </li>
        <li>
          <Link to="/core/rendering">Rendering &amp; hydration</Link> covers the
          DOM handoff for SSR output.
        </li>
      </ul>
    </article>
  );
}
