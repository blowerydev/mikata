import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Boundaries & transitions', section: 'Core Concepts', order: 9 };

const errorBoundary = await highlight(
  `import { ErrorBoundary } from 'mikata';

<ErrorBoundary
  fallback={(error, reset) => (
    <p role="alert">
      {error.message} <button onClick={reset}>Try again</button>
    </p>
  )}
>
  <Chart />
</ErrorBoundary>`,
  'tsx',
);

const lazyExample = await highlight(
  `import { lazy } from 'mikata';

const Editor = lazy(() => import('./Editor'), {
  fallback: () => <p>Loading editor...</p>,
  error: (error, retry) => (
    <p>
      {error.message} <button onClick={retry}>Retry</button>
    </p>
  ),
});

function Page() {
  return (
    <>
      <button onMouseEnter={() => Editor.preload()}>Edit</button>
      <Editor />
    </>
  );
}`,
  'tsx',
);

const suspense = await highlight(
  `import { Suspense } from 'mikata';
import { createQuery } from '@mikata/store';

function Profile() {
  const user = createQuery({
    key: () => ['user'],
    fn: async (): Promise<{ name: string }> => (await fetch('/api/user')).json(),
    suspend: true,
  });
  return <h2>{user.data()?.name}</h2>;
}

function Page() {
  return (
    <Suspense fallback={() => <p>Loading...</p>}>
      <Profile />
    </Suspense>
  );
}`,
  'tsx',
);

const portalExample = await highlight(
  `import { portal, show, signal } from 'mikata';

function Help() {
  const [open, setOpen] = signal(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>Help</button>
      {show(open, () => portal(
        () => (
          <div role="dialog" aria-label="Help">
            <button onClick={() => setOpen(false)}>Close</button>
          </div>
        ),
        document.body,
      ))}
    </div>
  );
}`,
  'tsx',
);

const transitionExample = await highlight(
  `import { signal, transition, transitionGroup } from 'mikata';

const [open, setOpen] = signal(false);
const [items, setItems] = signal([{ id: 1, name: 'First' }]);

<>
  <button onClick={() => setOpen(!open())}>Toggle</button>
  {transition(open, () => <p>Details</p>, undefined, { name: 'fade', duration: 200 })}

  <ul>
    {transitionGroup(
      items,
      (item, index) => <li>{index() + 1}. {item.name}</li>,
      () => <li>Nothing here</li>,
      { key: (item) => item.id, name: 'fade', duration: 200 },
    )}
  </ul>
</>`,
  'tsx',
);

const transitionCss = await highlight(
  `.fade-enter-active,
.fade-leave-active { transition: opacity 200ms; }

.fade-enter-from,
.fade-leave-to { opacity: 0; }`,
  'css',
);

export default function Boundaries() {
  useMeta({
    title: 'Boundaries & transitions - Mikata',
    description: 'Handle errors, lazy components, loading states, portals and animations.',
  });

  return (
    <article>
      <h1>Boundaries &amp; transitions</h1>
      <p>
        These helpers decide what to show while part of a page is loading, has
        failed, is entering or is leaving.
      </p>

      <h2>Catch errors</h2>
      <CodeBlock html={errorBoundary} />
      <p>
        <code>ErrorBoundary</code> catches errors thrown while its children are
        set up and, later, by effects they own. <code>reset()</code> builds the
        children again. For custom boundaries or telemetry, use{' '}
        <code>onError((err) =&gt; ...)</code> inside a component scope. Errors in
        event handlers and in promises you start yourself do not reach it, so
        catch those where they happen.
      </p>

      <h2>Load components on demand</h2>
      <CodeBlock html={lazyExample} />
      <p>
        The module needs a default export. <code>preload()</code> starts the
        import early. For whole pages, use <code>lazy</code> on the{' '}
        <Link to="/routing/router">route</Link> instead.
      </p>

      <h2>Wait for queries</h2>
      <CodeBlock html={suspense} />
      <p>
        <code>Suspense</code> waits for queries created inside it with{' '}
        <code>suspend: true</code>. In JSX, pass children directly (the compiler
        wraps JSX children in a lazy getter so they run inside the boundary&apos;s
        scope); when calling <code>Suspense()</code> outside JSX, pass a factory
        function <code>() =&gt; ...</code>. Once the children have been shown,
        later refetches do not bring the fallback back; use the query&apos;s{' '}
        <code>isFetching()</code> for that. <code>onMount()</code> callbacks
        of the children run once they are shown.
      </p>

      <h2>Render somewhere else</h2>
      <CodeBlock html={portalExample} />
      <p>
        <code>portal()</code> takes an element or a CSS selector. The content
        keeps its context and is removed with its owner. The server leaves only a
        placeholder, so portal content first appears in the browser.
      </p>

      <h2>Animate enter and leave</h2>
      <p>
        <code>transition()</code> works like <code>show()</code> and{' '}
        <code>transitionGroup()</code> like <code>each()</code>, with an options
        object at the end.
      </p>
      <CodeBlock html={transitionExample} />
      <CodeBlock html={transitionCss} />
      <p>
        With <code>name: 'fade'</code>, an entering element gets{' '}
        <code>fade-enter-from</code>, <code>fade-enter-active</code> and{' '}
        <code>fade-enter-to</code>; a leaving one gets the matching{' '}
        <code>fade-leave-*</code> classes.
      </p>
      <ul>
        <li><code>duration</code> is the longest time to wait for the CSS to finish. It defaults to 300 ms, so raise it for longer animations.</li>
        <li><code>appear: true</code> also animates the first render.</li>
        <li><code>mode</code> is <code>'out-in'</code> or <code>'in-out'</code>; without it both elements animate together.</li>
        <li><code>enterFrom</code>, <code>leaveTo</code> and the other class options replace individual class names.</li>
        <li><code>onEnter(el, done)</code> and <code>onLeave(el, done)</code> run a JavaScript animation, with <code>onBefore*</code> and <code>onAfter*</code> hooks around them.</li>
      </ul>

      <h2>Where next</h2>
      <ul>
        <li><Link to="/core/control-flow">Control flow</Link> covers <code>show</code>, <code>each</code> and <code>switchMatch</code>.</li>
        <li><Link to="/state/queries">Queries &amp; mutations</Link> covers loading and error state per query.</li>
        <li><Link to="/ui/overlays">Overlays</Link> has ready-made dialogs, menus and tooltips.</li>
      </ul>
    </article>
  );
}
