import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'DevTools', section: 'Tooling', order: 6 };

const labels = await highlight(
  `import { computed, effect, signal } from 'mikata';

// In a .tsx or .jsx file, these two are labelled "count" and "doubled".
const [count, setCount] = signal(0);
const doubled = computed(() => count() * 2);

// An effect has no name of its own, so give it one.
effect(() => console.log(doubled()), 'log doubled');`,
  'ts',
);

const api = await highlight(
  `__MIKATA_DEVTOOLS__.stats();           // how many signals, computeds and effects exist
__MIKATA_DEVTOOLS__.search('count');   // nodes whose label contains "count"
__MIKATA_DEVTOOLS__.why(12);           // node 12 and everything it depends on
__MIKATA_DEVTOOLS__.subscribers(12);   // node 12 and everything that depends on it
__MIKATA_DEVTOOLS__.components();      // the component tree
__MIKATA_DEVTOOLS__.findComponent($0); // the component that owns the selected element`,
  'js',
);

const why = await highlight(
  `console.table(__MIKATA_DEVTOOLS__.why(12), ['id', 'label', 'value', 'lastChangedAt']);`,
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
        <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> on a Mac. If the browser uses
        the shortcut itself, run <code>__MIKATA_DEVTOOLS__.show()</code> in the
        console.
      </p>
      <p>
        Drag the panel by its header, and resize it from its top left corner. It
        keeps its place and size when you reload.
      </p>

      <h2>What each tab shows</h2>

      <h3>Overview</h3>
      <p>
        How many signals, computed values, effects and components exist, and how
        many are dirty. Below that are the five effects whose last run took the
        longest, and the five values that changed most often.
      </p>

      <h3>Signals</h3>
      <p>
        Every signal and computed value, with its current value, the component
        that created it, how often and how long ago it changed, and how many
        subscribers it has.
      </p>

      <h3>Effects</h3>
      <p>
        Every effect, with the number of values it depends on, the time its last
        run took, and the time of all runs together. Most are render effects,
        which Mikata creates to update the page. Those that read no signals never
        run again, so they are not listed.
      </p>

      <h3>Components</h3>
      <p>
        The tree of mounted components. Point at one to highlight it on the page.
        Click it to scroll there and log its element to the console. A count like{' '}
        <code>2s · 5fx</code> is its signals, including computed values, and its
        effects. Components with the same name share one count. A dimmed component
        is not in the page right now.
      </p>

      <h3>Badges</h3>
      <table>
        <thead>
          <tr>
            <th>Badge</th>
            <th>Meaning</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['SIG', 'A signal.'],
            ['CMP', 'A computed value.'],
            ['FX', 'An effect from effect().'],
            ['RFX', 'A render effect, which updates the page.'],
            ['dirty', 'Out of date, and not run again yet. A computed value stays dirty until something reads it, so this is not a problem by itself.'],
          ].map(([badge, meaning]) => (
            <tr>
              <td>
                <code>{badge}</code>
              </td>
              <td>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Look into a signal or effect</h2>
      <p>Click a row in Signals or Effects to see more:</p>
      <ul>
        <li><strong>value</strong> is the whole value, where the row has a short form.</li>
        <li><strong>sources</strong> are what it depends on, and <strong>subscribers</strong> what depends on it. Click one to go to it.</li>
        <li><strong>created</strong> is the code that created it. Click a line to open it in your editor.</li>
      </ul>
      <p>
        The first lines under <strong>created</strong> are often inside Mikata, with
        your own code below them. The line numbers shown are those of the compiled
        code, but the link opens the original line. Links need the Mikata Vite
        plugin and its dev server. If the wrong editor opens, set the{' '}
        <code>LAUNCH_EDITOR</code> environment variable to the command of yours
        before you start the server.
      </p>

      <h2>Filter, pause and pick</h2>
      <ul>
        <li>The <strong>filter</strong> in Signals and Effects matches labels, component names and exact ids.</li>
        <li><strong>Pause</strong> stops the refresh that runs twice a second. You can still change tabs, filter and open rows, which shows the values of that moment.</li>
        <li><strong>Pick</strong> finds the component behind something on the page. Point to see its name, click to log it to the console, or press <kbd>Esc</kbd> to stop.</li>
      </ul>

      <h2>Name your signals</h2>
      <p>
        Labels are shown in the panel and in warnings. Without one you only see an
        id, like <code>#12</code>. In <code>.tsx</code> and <code>.jsx</code> files,
        the <Link to="/core/compiler">compiler</Link> labels signals and computed
        values with the name of their variable. In other files, and for effects,
        pass the label as the last argument.
      </p>
      <CodeBlock html={labels} />

      <h2>Find out why an effect ran</h2>
      <ol>
        <li>Open the panel before you cause the run, and leave it running. It only notices changes while it is open and not paused.</li>
        <li>Do what makes the effect run.</li>
        <li>In Effects, filter by its label and click its row.</li>
        <li>Click each of its sources. The one that changed last is the likely cause. If that is a computed value, look at its sources too.</li>
      </ol>
      <p>
        The console can do the last step at once. Use the id from the row, and look
        for the highest <code>lastChangedAt</code>. It is 0 for what has not changed.
      </p>
      <CodeBlock html={why} />

      <h2>Find a slow effect</h2>
      <ol>
        <li>Do what feels slow, then look at <strong>Slowest effects</strong> in Overview.</li>
        <li>In Effects, filter by the label or component shown there. A high total with a short last run means the effect runs too often.</li>
        <li>Click the row, then a line under <strong>created</strong>, to open its code.</li>
      </ol>
      <p>
        Several changes between two refreshes count as one, so use the change
        counts to compare values, not as exact numbers.
      </p>

      <h2>Use the console</h2>
      <CodeBlock html={api} />
      <p>
        <code>list(kind)</code>, <code>inspect(id)</code> and{' '}
        <code>graph()</code> return nodes. A kind is <code>'signal'</code>,{' '}
        <code>'computed'</code>, <code>'effect'</code> or{' '}
        <code>'renderEffect'</code>. <code>show()</code>, <code>hide()</code> and{' '}
        <code>toggle()</code> control the panel.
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
        useTimeout</Link>, which clean up for you. Listeners on elements that
        the effect creates do not count, as they go away together.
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
