import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Props & lifecycle helpers', section: 'Core Concepts', order: 10 };

const forwarding = await highlight(
  `import { mergeProps, splitProps } from 'mikata';

interface TagProps {
  tone?: 'info' | 'warning';
  title?: string;
  children?: Node | string;
}

function Tag(props: TagProps) {
  const [local, rest] = splitProps(props, ['tone', 'children']);
  const settings = mergeProps({ tone: 'info' }, local);
  return <span {...rest} data-tone={settings.tone}>{local.children}</span>;
}`,
  'tsx',
);

const dynamicProps = await highlight(
  `import { reactiveProps, signal } from 'mikata';
import { Button } from '@mikata/ui';

const [busy, setBusy] = signal(false);

// Equivalent to <Button loading={busy()}>, for props built in code.
const props = reactiveProps({ loading: busy });
const button = Button(props);`,
  'ts',
);

const derived = await highlight(
  `import { createDerivedSignal } from 'mikata';

function Quantity(props: { value?: number }) {
  const quantity = createDerivedSignal(() => props.value, 1);
  return <p>{quantity()} in your basket</p>;
}`,
  'tsx',
);

const subscriptions = await highlight(
  `import { onMount, signal, useEventListener, useInterval, useSubscription } from 'mikata';

function Status() {
  const [now, setNow] = signal('');
  const [online, setOnline] = signal(true);

  onMount(() => {
    useInterval(() => setNow(new Date().toLocaleTimeString()), 1000);
    useEventListener(window, 'online', () => setOnline(true));
    useEventListener(window, 'offline', () => setOnline(false));
    useSubscription(() => socket.subscribe(handleMessage));
  });

  return <p>{now()} {online() ? 'Online' : 'Offline'}</p>;
}`,
  'tsx',
);

const observer = await highlight(
  `import { createRef, signal, useResizeObserver } from 'mikata';

function Panel() {
  const panel = createRef<HTMLDivElement>();
  const [width, setWidth] = signal(0);

  // Accepts a Ref directly (defers until mount) or a reactive getter.
  useResizeObserver(panel, ([entry]) => setWidth(entry.contentRect.width));

  return <div ref={panel}>{width()} px wide</div>;
}`,
  'tsx',
);

const owner = await highlight(
  `import { effect, getCurrentScope, runWithOwner } from 'mikata';

function Editor() {
  const scope = getCurrentScope();

  async function start() {
    const editor = await loadEditor();
    // After an await there is no active scope, so name the owner.
    runWithOwner(scope, () => {
      effect(() => editor.setTheme(theme()));
    });
  }

  return <button onClick={start}>Start</button>;
}`,
  'tsx',
);

const deferred = await highlight(
  `import { hydrate } from 'mikata';

hydrate(() => <App />, document.getElementById('root')!, { defer: 'idle' });`,
  'tsx',
);

export default function PropsLifecycle() {
  useMeta({
    title: 'Props & lifecycle helpers - Mikata',
    description: 'Forward props without losing reactivity and tie timers, listeners and observers to a component.',
  });

  return (
    <article>
      <h1>Props &amp; lifecycle helpers</h1>
      <p>
        Props are getters, and components run once. These helpers keep both
        working when you forward props or connect to browser APIs.
      </p>

      <h2>Defaults and forwarding</h2>
      <p>
        Destructuring or assigning props reads their value once.{' '}
        <code>mergeProps()</code> and <code>splitProps()</code> copy the getters
        instead, so the result keeps updating.
      </p>
      <CodeBlock html={forwarding} />
      <p>
        Later sources win in <code>mergeProps()</code>, even when their value is{' '}
        <code>undefined</code>. A prop the caller leaves out is not copied, so
        the default stays.
      </p>

      <h2>Props built in code</h2>
      <CodeBlock html={dynamicProps} />

      <h2>A default for a changing value</h2>
      <CodeBlock html={derived} />
      <p>
        The result is read-only. The second argument is used while the getter
        returns <code>null</code> or <code>undefined</code>, including after a
        prop that was set becomes empty.
      </p>

      <h2>Timers, events and subscriptions</h2>
      <p>
        Each helper is SSR-safe and cleans up automatically when the component or
        effect that called it is disposed. <code>onMount()</code> runs inside the
        component&apos;s owning scope and also registers any cleanup function you
        return from its callback.
      </p>
      <CodeBlock html={subscriptions} />
      <p>
        <code>useTimeout()</code> is the one-shot version of{' '}
        <code>useInterval()</code>. Both return the timer id (or <code>0</code>{' '}
        during SSR).
      </p>

      <h2>Observe elements</h2>
      <CodeBlock html={observer} />
      <p>
        <code>useResizeObserver()</code>, <code>useMutationObserver()</code>,
        and <code>useIntersectionObserver()</code> accept an element, a{' '}
        <code>Ref</code>, or a reactive getter, wait until mount when a ref is
        not yet attached, and return <code>null</code> during SSR.
      </p>

      <h2>Scopes and async code</h2>
      <p>
        Effects, cleanup and context belong to the scope that is active when they
        are created. Save it with <code>getCurrentScope()</code> and return to it
        with <code>runWithOwner()</code>.
      </p>
      <CodeBlock html={owner} />
      <p>
        <code>createScope()</code> makes a scope you dispose yourself.{' '}
        <code>isSignal()</code> and <code>isReactive()</code> test whether a value
        is a signal getter or a reactive object.
      </p>

      <h2>Delay hydration</h2>
      <p>
        <code>hydrate()</code> can wait before it attaches to server HTML.{' '}
        <code>defer</code> is <code>'css'</code>, <code>'load'</code>,{' '}
        <code>'idle'</code> or a function that returns a promise. The same waits
        are exported as <code>whenStylesheetsReady()</code>,{' '}
        <code>whenLoad()</code> and <code>whenIdle(timeout?)</code>.
      </p>
      <CodeBlock html={deferred} />

      <h2>Where next</h2>
      <ul>
        <li><Link to="/core/reactivity">Reactivity</Link> covers signals, effects and cleanup.</li>
        <li><Link to="/ui/utilities">UI utilities</Link> has ready-made signals for media queries, focus, hotkeys and more.</li>
        <li><Link to="/tooling/devtools">DevTools</Link> shows which scope owns what.</li>
      </ul>
    </article>
  );
}
