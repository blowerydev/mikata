import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'DevTools', section: 'Tooling', order: 6 };

const labels = await highlight(
  `import { computed, effect, signal } from 'mikata';

const [count, setCount] = signal(0, 'count');
const doubled = computed(() => count() * 2, 'doubled');
effect(() => console.log(doubled()), 'log doubled');`,
  'ts',
);

const api = await highlight(
  `__MIKATA_DEVTOOLS__.stats();           // how many signals, computeds and effects exist
__MIKATA_DEVTOOLS__.search('count');   // nodes whose label contains "count"
__MIKATA_DEVTOOLS__.why(12);           // everything node 12 depends on
__MIKATA_DEVTOOLS__.subscribers(12);   // everything that depends on node 12
__MIKATA_DEVTOOLS__.components();      // the component tree
__MIKATA_DEVTOOLS__.findComponent($0); // the component that owns the selected element`,
  'js',
);

const overlay = await highlight(
  `import { hydrate, render } from 'mikata';

render(() => <App />, document.getElementById('root')!, { errorOverlay: false });

// The same option exists for hydrate().
hydrate(() => <App />, document.getElementById('root')!, { errorOverlay: false });`,
  'tsx',
);

export default function DevTools() {
  useMeta({
    title: 'DevTools - Mikata',
    description: 'Inspect signals, effects and components, and understand development warnings.',
  });

  return (
    <article>
      <h1>DevTools</h1>
      <p>
        Development builds include a panel for signals, effects and components.
        It needs no extension or setup, and production builds leave it out.
      </p>

      <h2>Open the panel</h2>
      <p>
        Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>, or{' '}
        <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> on a Mac. The tabs are{' '}
        Overview, Signals, Effects and Components. If the browser uses the
        shortcut itself, run <code>__MIKATA_DEVTOOLS__.show()</code> in the
        console.
      </p>

      <h2>Name your signals</h2>
      <p>
        The last argument of <code>signal()</code>, <code>computed()</code> and{' '}
        <code>effect()</code> is a label. It is shown in the panel and in
        warnings.
      </p>
      <CodeBlock html={labels} />

      <h2>Use the console</h2>
      <CodeBlock html={api} />
      <p>
        <code>list(kind)</code>, <code>inspect(id)</code> and{' '}
        <code>graph()</code> return nodes, and <code>show()</code>,{' '}
        <code>hide()</code> and <code>toggle()</code> control the panel.
      </p>

      <h2>Error overlay</h2>
      <p>
        Uncaught errors and unhandled promise rejections appear over the page
        during development. Turn that off per app, or set{' '}
        <code>window.__MIKATA_ERROR_OVERLAY__ = false</code> before the app
        starts.
      </p>
      <CodeBlock html={overlay} />

      <h2>Leak warnings</h2>
      <p>
        If an effect adds an event listener or timer and does not remove it, the
        console reports a possible subscription leak. Return a cleanup function,
        call <code>onCleanup()</code>, or use{' '}
        <Link to="/core/props-lifecycle">useEventListener, useInterval or
        useTimeout</Link>, which clean up for you.
      </p>

      <h2>For integrations</h2>
      <p>
        <code>render()</code> and <code>hydrate()</code> install everything
        above. A tool that renders without them can call{' '}
        <code>installDevTools()</code>, <code>installErrorOverlay()</code>,{' '}
        <code>uninstallErrorOverlay()</code> and{' '}
        <code>reportOverlayError(title, error)</code>.
      </p>

      <h2>Where next</h2>
      <ul>
        <li><Link to="/core/reactivity">Reactivity</Link> explains what the graph shows.</li>
        <li><Link to="/tooling/eslint">ESLint plugin</Link> catches common reactivity mistakes in the editor.</li>
      </ul>
    </article>
  );
}
