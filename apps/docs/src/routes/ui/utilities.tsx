import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';
import { Callout } from '../../components/Callout';

export const nav = { title: 'UI utilities', section: 'UI', order: 12 };

const basics = await highlight(
  `import { show, signal } from 'mikata';
import {
  Button, createDebouncedSignal, createDisclosure, Modal, onHotkeys, Stack, TextInput,
} from '@mikata/ui';

function Search() {
  const dialog = createDisclosure();
  const [query, setQuery] = signal('');
  const settledQuery = createDebouncedSignal(query, 250);

  onHotkeys({ 'mod+k': () => dialog.open() });

  return (
    <>
      <Button onClick={dialog.open}>Search</Button>
      {show(dialog.opened, () => (
        <Modal onClose={dialog.close} title="Search">
          <Stack>
            <TextInput label="Find" onInput={(event) => setQuery(event.currentTarget.value)} />
            <p>Results for {settledQuery()}</p>
          </Stack>
        </Modal>
      ))}
    </>
  );
}`,
  'tsx',
);

const browserOnly = await highlight(
  `import { effect, onMount, signal } from 'mikata';
import { createMediaQuery } from '@mikata/ui';

function Navigation() {
  const [wide, setWide] = signal(false); // what the server renders

  onMount(() => {
    const matches = createMediaQuery('(min-width: 60rem)');
    effect(() => setWide(matches()));
  });

  return <nav data-layout={wide() ? 'row' : 'menu'} />;
}`,
  'tsx',
);

const virtualizer = await highlight(
  `import { VirtualList } from '@mikata/ui';

const rows = Array.from({ length: 10_000 }, (_, i) => ({ name: \`Row \${i + 1}\` }));

<VirtualList
  data={rows}
  itemSize={36}
  size={400}
  renderItem={(row) => <div>{row.name}</div>}
/>`,
  'tsx',
);

const labels = await highlight(
  `import { provideUILabels } from '@mikata/ui';

function App() {
  provideUILabels({
    close: 'Fermer',
    loading: 'Chargement...',
    noResults: 'Aucun résultat',
  });
  return <main>{/* app */}</main>;
}`,
  'tsx',
);

export default function UIUtilities() {
  useMeta({
    title: 'UI utilities - Mikata',
    description: 'Signals and behaviors for dialogs, hotkeys, focus, media queries, storage and more.',
  });

  return (
    <article>
      <h1>UI utilities</h1>
      <p>
        <code>@mikata/ui</code> exports the helpers its components are built
        from. Names starting with <code>create</code> hold state and return
        signals or controls. Names starting with <code>on</code> attach behavior.
        Both clean up with the component that calls them.
      </p>
      <CodeBlock html={basics} />

      <h2>State</h2>
      <table>
        <thead><tr><th>Function</th><th>Returns</th></tr></thead>
        <tbody>
          <tr><td><code>createDisclosure(initial?)</code></td><td><code>opened</code>, <code>open</code>, <code>close</code> and <code>toggle</code></td></tr>
          <tr><td><code>createToggle(options)</code></td><td><code>value</code>, <code>toggle</code> and <code>set</code>, cycling through the options</td></tr>
          <tr><td><code>createDebouncedSignal(source, delay)</code></td><td>A signal that updates once the source stops changing</td></tr>
          <tr><td><code>createThrottledSignal(source, interval)</code></td><td>A signal that updates at most once per interval</td></tr>
          <tr><td><code>createPrevious(source)</code></td><td>The source's previous value</td></tr>
          <tr><td><code>createLocalStorage(key, initial)</code></td><td>A signal pair saved to local storage. See <Link to="/state/persistence">persistence</Link> for versions and other storage</td></tr>
          <tr><td><code>createClipboard(timeout?)</code></td><td><code>copy(text)</code>, <code>copied</code>, <code>error</code> and <code>reset</code></td></tr>
          <tr><td><code>createInterval(callback, delay, options?)</code></td><td><code>active</code>, <code>start</code>, <code>stop</code> and <code>toggle</code></td></tr>
          <tr><td><code>createTimeout(callback, delay, options?)</code></td><td><code>start</code> and <code>clear</code></td></tr>
        </tbody>
      </table>

      <h2>Browser and device</h2>
      <table>
        <thead><tr><th>Function</th><th>Signal value</th></tr></thead>
        <tbody>
          <tr><td><code>createMediaQuery(query)</code></td><td>Whether the query matches</td></tr>
          <tr><td><code>createReducedMotion()</code></td><td>Whether the user prefers reduced motion</td></tr>
          <tr><td><code>createViewportSize()</code></td><td>Window <code>width</code> and <code>height</code></td></tr>
          <tr><td><code>createNetworkStatus()</code></td><td>Whether the browser is online</td></tr>
          <tr><td><code>createPageVisibility()</code></td><td>Whether the tab is visible</td></tr>
          <tr><td><code>createIdle(timeout, options?)</code></td><td>Whether the user has been inactive that long</td></tr>
          <tr><td><code>createOs()</code></td><td>The operating system, from the user agent</td></tr>
          <tr><td><code>createResizeObserver(ref)</code></td><td>The element's <code>width</code> and <code>height</code></td></tr>
          <tr><td><code>createIntersection(ref, options?)</code></td><td>Returns <code>entry</code> and <code>isIntersecting</code></td></tr>
        </tbody>
      </table>

      <h2>Behavior</h2>
      <table>
        <thead><tr><th>Function</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td><code>{'onHotkeys(map, { allowInInputs })'}</code></td><td>Handles shortcuts such as <code>mod+k</code>, where <code>mod</code> is Command on a Mac and Control elsewhere. Ignored while typing unless <code>allowInInputs</code> is set</td></tr>
          <tr><td><code>onClickOutside(ref, handler)</code></td><td>Runs when a click lands outside the element</td></tr>
          <tr><td><code>{'onFocusTrap(ref, { initialFocus })'}</code></td><td>Keeps keyboard focus inside the element, and restores it afterwards</td></tr>
          <tr><td><code>onScrollLock()</code></td><td>Stops the page from scrolling</td></tr>
          <tr><td><code>onDocumentTitle(getTitle)</code></td><td>Keeps the tab title in step with a signal. In Kit, use <Link to="/app/metadata">useMeta</Link></td></tr>
          <tr><td><code>onPageLeave(shouldBlock)</code></td><td>Asks before the tab is closed or reloaded. For moves inside the app use a <Link to="/routing/router">router guard</Link></td></tr>
          <tr><td><code>onWindowEvent()</code>, <code>onDocumentEvent()</code></td><td>Typed event listeners</td></tr>
        </tbody>
      </table>

      <h2>Server rendering</h2>
      <Callout variant="warning" title="Call browser-only utilities inside onMount()">
        <p>
          <code>createMediaQuery</code>, <code>createReducedMotion</code>,{' '}
          <code>createViewportSize</code>, <code>createNetworkStatus</code>,{' '}
          <code>onPageLeave</code>, <code>onScrollLock</code> and{' '}
          <code>onWindowEvent</code> read <code>window</code> or the page body as
          soon as they are called, which fails on the server. In a server-rendered
          app, call them in <code>onMount()</code>.
        </p>
      </Callout>
      <CodeBlock html={browserOnly} />

      <h2>Large lists</h2>
      <p>
        <code>VirtualList</code> renders only the visible rows.{' '}
        <code>createVirtualizer()</code> is the logic behind it, for a layout of
        your own. The list reads <code>data</code> once, when it is created.
      </p>
      <CodeBlock html={virtualizer} />

      <h2>Built-in text</h2>
      <p>
        Components use short English labels for buttons and empty states. Replace
        any of them for the part of the app below the call.
      </p>
      <CodeBlock html={labels} />
      <p>
        The other keys are <code>previous</code>, <code>next</code>,{' '}
        <code>required</code>, <code>optional</code>, <code>showPassword</code>,{' '}
        <code>hidePassword</code>, <code>clear</code> and <code>remove</code>.
        Your own components can read them with <code>useUILabels()</code>.
      </p>

      <h2>For component authors</h2>
      <ul>
        <li><code>mergeClasses(...classes)</code> joins class names and skips empty ones.</li>
        <li><code>mergeRefs(...refs)</code> fills several refs from one element.</li>
        <li><code>uniqueId(prefix?)</code> makes ids for labels and descriptions.</li>
        <li><code>copyText(text)</code> copies without tracking state.</li>
        <li><code>useTheme()</code>, <code>useDirection()</code> and <code>useComponentDefaults()</code> read the nearest <Link to="/ui/theming">theme</Link>. <code>flattenTheme()</code> turns a theme into CSS variables.</li>
      </ul>
      <p>
        The names <code>useDisclosure</code>, <code>useClickOutside</code>,{' '}
        <code>useFocusTrap</code>, <code>useScrollLock</code>,{' '}
        <code>useMediaQuery</code>, <code>useLocalStorage</code> and{' '}
        <code>useId</code> are deprecated aliases.
      </p>

      <h2>Where next</h2>
      <ul>
        <li><Link to="/ui/components">Component props</Link> lists every component.</li>
        <li><Link to="/core/props-lifecycle">Props &amp; lifecycle helpers</Link> covers timers, listeners and observers without the UI package.</li>
      </ul>
    </article>
  );
}
