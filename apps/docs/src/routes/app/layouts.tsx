import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Layouts', section: 'App Framework', order: 3 };

const layoutExample = await highlight(
  `// src/routes/_layout.tsx
import { routeOutlet } from '@mikata/router';

export default function RootLayout() {
  return (
    <>
      <header>Acme</header>
      <main>{routeOutlet()}</main>
    </>
  );
}`,
  'tsx',
);

const nestedTree = await highlight(
  `src/routes/
  _layout.tsx          wraps every page
  dashboard/
    _layout.tsx        wraps /dashboard/*
    index.tsx          /dashboard
    settings.tsx       /dashboard/settings`,
  'text',
);

const metaExample = await highlight(
  `// src/routes/dashboard/_layout.tsx
import { useMeta } from '@mikata/kit/head';
import { routeOutlet } from '@mikata/router';

export default function DashboardLayout() {
  useMeta({
    title: 'Dashboard - Acme',
    meta: [{ name: 'robots', content: 'noindex' }],
  });

  return <section class="dashboard">{routeOutlet()}</section>;
}`,
  'tsx',
);

export default function Layouts() {
  useMeta({
    title: 'Layouts - Mikata Kit',
    description: 'Use _layout routes to wrap Mikata Kit page subtrees.',
  });

  return (
    <article>
      <h1>Layouts</h1>
      <p>
        A <code>_layout.tsx</code> file wraps every matching child route in its
        folder. Layouts are ordinary Mikata components, so they can provide
        context, render navigation, register metadata, and keep persistent UI
        around the active page.
      </p>

      <h2>Root layout</h2>
      <p>
        Render <code>routeOutlet()</code> where the matched child page should
        appear. The root layout is the usual place for app chrome, providers,
        global navigation, and shell-level error boundaries.
      </p>
      <CodeBlock html={layoutExample} />

      <h2>Nested layouts</h2>
      <p>
        Layouts compose from parent to child. In this tree, requests for{' '}
        <code>/dashboard/settings</code> render the root layout, then the
        dashboard layout, then the settings page.
      </p>
      <CodeBlock html={nestedTree} />

      <h2>Metadata in layouts</h2>
      <p>
        <code>useMeta()</code> works in layouts and pages. Parent tags remain
        active while the layout is mounted, and child pages can override
        deduplicated tags such as <code>title</code>, descriptions, and
        canonical links.
      </p>
      <CodeBlock html={metaExample} />

      <h2>Navigation and recovery</h2>
      <p>
        Guards run before the URL changes on programmatic navigation. Their
        third argument is an abort signal for that attempt. Once a destination
        commits, Kit aborts obsolete loads and waits for route imports and data.
        {' '}
        <code>afterNavigate</code> observes the commit. To wait for route work,
        await <code>router.navigate(to)</code> and then <code>router.whenReady()</code>.
        Check <code>router.navigationError()</code> after it settles.
      </p>
      <p>
        Guards do not run for the URL the app opens on. Check access in a
        server loader or action as well, because a visitor can load any URL
        directly. The <Link to="/routing/router">client router guide</Link>{' '}
        covers guard order and redirects.
      </p>
      <p>
        <code>router.isNavigating()</code> includes guards.
        {' '}
        <code>router.pending()</code> covers imports and data after commit.
        Pass <code>lazyFallback</code> to show a loading view or
        {' '}
        <code>errorFallback(error, retry)</code> for custom recovery. The
        default alert offers Retry without adding another history entry.
      </p>
      <p>
        Outlets swap pages directly. Remove the formerly ignored
        {' '}
        <code>transition</code> option from routes, router configuration and
        outlet calls. Use <code>routeOutlet()</code> without arguments. Component
        transitions and their types remain available from <code>@mikata/runtime</code>.
      </p>

      <h2>Layout boundaries</h2>
      <ul>
        <li>Layouts are route modules, so they can use imports shared by their subtree.</li>
        <li>Files named <code>_layout</code> do not create standalone URLs.</li>
        <li>
          Layouts can export a universal loader. If an index page shares its
          layout’s path, they share one data key and the deepest loader wins.
        </li>
        <li>Use colocated <code>_helpers.ts</code> files for non-route utilities.</li>
      </ul>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/app/loaders">Loaders</Link> explains how matched layouts
          and pages receive data.
        </li>
        <li>
          <Link to="/app/metadata">Metadata &amp; head</Link> covers the head
          registry used by layouts and pages.
        </li>
      </ul>
    </article>
  );
}
