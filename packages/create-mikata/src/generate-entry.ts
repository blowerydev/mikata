// Generate src/main.tsx, src/App.tsx, src/pages/*.tsx, and src/App.test.tsx
// based on the selected feature set. Programmatic generation avoids the
// combinatorial matrix in conditional template blocks - especially inside
// JSX where /* @if */ markers would leave orphan braces.
//
// main.tsx mounts Root, which wires whichever providers (ThemeProvider, i18n,
// router) are selected and renders App.
//
// App.tsx shows a simple demo built from the selected features. When router is
// selected, App.tsx becomes the shell with nav + routeOutlet(), and routes live
// in src/pages/.
//
// pages/Home.tsx is generated only when router is selected; it carries the
// simple-app demo content so those features aren't orphaned when the router
// shell replaces the App demo.
//
// App.test.tsx is generated only when testing is selected, and wraps App in the
// same providers as main.tsx.
//
// Kit apps have no App or main.tsx. Their providers go in src/routes/_layout.tsx,
// the demo in src/routes/index.tsx, stylesheets in src/index.css (linked through
// the plugin's `css` option), and app.test.ts renders a route on the server.

import type { Feature } from './types.js';

export function generateMainTsx(features: Set<Feature>): string {
  const imports: string[] = [`import { render } from 'mikata';`];
  if (features.has('ui')) imports.push(`import { ThemeProvider } from '@mikata/ui';`, `import '@mikata/ui/styles.css';`);
  if (features.has('tailwind')) imports.push(`import './index.css';`);
  const providers = generateProviders(features);
  imports.push(...providers.imports, `import { App } from './App';`);

  return (
    imports.join('\n') +
    '\n\n' +
    generateRoot(features, providers.setup) +
    '\n' +
    `render(Root, document.getElementById('app')!);\n`
  );
}

export function generateAppTsx(features: Set<Feature>): string {
  if (features.has('router')) return generateRouterShell(features);
  return generateSimpleApp(features);
}

/**
 * Home page when router is selected - carries the simple-app demo so the
 * selected features aren't orphaned by the router shell.
 */
export function generateRouterHome(features: Set<Feature>): string {
  return generateDemoModule(features, {
    exportName: 'Home',
    srcPath: '..',
    file: 'src/pages/Home.tsx',
  });
}

export function generateRouterAbout(): string {
  return (
    `export function About() {\n` +
    `  return (\n` +
    `    <section>\n` +
    `      <h1>About</h1>\n` +
    `      <p>Mikata is a signals-first framework with no virtual DOM.</p>\n` +
    `    </section>\n` +
    `  );\n` +
    `}\n`
  );
}

export function generateAppTest(features: Set<Feature>): string {
  const imports: string[] = [
    `import { describe, it, expect } from 'vitest';`,
    `import { renderComponent, flushSync } from '@mikata/testing';`,
  ];
  if (features.has('ui')) imports.push(`import { ThemeProvider } from '@mikata/ui';`);
  const providers = generateProviders(features);
  imports.push(...providers.imports, `import { App } from './App';`);

  return (
    imports.join('\n') +
    '\n\n' +
    generateRoot(features, providers.setup) +
    '\n' +
    `describe('App', () => {\n` +
    `  it('renders without crashing', () => {\n` +
    `    const r = renderComponent(Root, {});\n` +
    `    flushSync();\n` +
    `    expect(r.container.textContent?.length ?? 0).toBeGreaterThan(0);\n` +
    `    r.dispose();\n` +
    `  });\n` +
    `});\n`
  );
}

/** Sample test for kit apps: renders the home route the way the server does. */
export function generateKitTest(features: Set<Feature>): string {
  const store = features.has('store');
  return (
    `// @vitest-environment node\n` +
    `import { expect, it${store ? ', vi' : ''} } from 'vitest';\n` +
    `import { render } from './entry-server';\n\n` +
    (store
      ? `// The home page loads todos during the server render. Keep the test offline.\n` +
        `vi.stubGlobal('fetch', async () => Response.json([{ id: 1, title: 'Write a test' }]));\n\n`
      : '') +
    `it('renders the home page', async () => {\n` +
    `  const { html, status } = await render({ url: '/' });\n` +
    `  expect(status).toBe(200);\n` +
    `  expect(html).toContain('${features.has('i18n') ? 'Hello World' : 'Hello, Mikata Kit!'}');\n` +
    (store ? `  expect(html).toContain('Write a test');\n` : '') +
    `});\n`
  );
}

const DEMO_FEATURES: Feature[] = ['ui', 'icons', 'form', 'i18n', 'store', 'persist'];

/**
 * Files a kit app needs for the selected features, keyed by project path.
 * They replace the plain pages from the kit template, which are kept when no
 * feature needs wiring.
 */
export function generateKitFiles(features: Set<Feature>): Map<string, string> {
  const files = new Map<string, string>();
  const styles: string[] = [];
  if (features.has('ui')) styles.push('@mikata/ui/styles.css');
  if (features.has('tailwind')) styles.push('tailwindcss');
  if (styles.length > 0) {
    files.set('src/index.css', styles.map((s) => `@import "${s}";\n`).join(''));
  }
  if (features.has('ui') || features.has('i18n')) {
    files.set('src/routes/_layout.tsx', generateKitLayout(features));
  }
  if (DEMO_FEATURES.some((f) => features.has(f))) {
    files.set(
      'src/routes/index.tsx',
      generateDemoModule(features, {
        exportName: 'Home',
        srcPath: '..',
        file: 'src/routes/index.tsx',
        kit: true,
      })
    );
  }
  return files;
}

function generateKitLayout(features: Set<Feature>): string {
  const ui = features.has('ui');
  const i18n = features.has('i18n');
  const imports = [`import { routeOutlet, Link } from '@mikata/router';`];
  if (ui) imports.push(`import { ThemeProvider } from '@mikata/ui';`);
  if (i18n) imports.push(`import { provideI18n } from 'mikata';`, `import { createAppI18n } from '../i18n';`);
  const linkClass = ui ? ` class="mkt-anchor"` : '';
  const shell = `<div style={{ padding: '2rem', maxWidth: '48rem', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
  <nav style={{ marginBottom: '1.5rem' }}>
    <Link${linkClass} to="/" style="margin-right: 1rem">Home</Link>
    <Link${linkClass} to="/about">About</Link>
  </nav>
  {routeOutlet()}
</div>`;
  const tree = ui ? `<ThemeProvider>\n${indent(shell, 2)}\n</ThemeProvider>` : shell;
  return (
    imports.join('\n') +
    '\n\nexport default function Layout() {\n' +
    (i18n ? `  provideI18n(createAppI18n());\n` : '') +
    `  return (\n${indent(tree, 4)}\n  );\n}\n`
  );
}

/** Imports and setup calls for the providers App needs around it. */
function generateProviders(features: Set<Feature>): { imports: string[]; setup: string[] } {
  const imports: string[] = [];
  const setup: string[] = [];
  if (features.has('i18n')) {
    imports.push(`import { provideI18n } from 'mikata';`, `import { i18n } from './i18n';`);
    setup.push('  provideI18n(i18n);');
  }
  if (features.has('router')) {
    imports.push(`import { provideRouter } from 'mikata';`, `import { router } from './router';`);
    setup.push('  provideRouter(router);');
  }
  return { imports, setup };
}

function generateRoot(features: Set<Feature>, setup: string[]): string {
  const app = features.has('ui')
    ? `<ThemeProvider>\n      <App />\n    </ThemeProvider>`
    : '<App />';
  return `function Root() {\n${[...setup, `  return (\n    ${app}\n  );`].join('\n')}\n}\n`;
}

function generateRouterShell(features: Set<Feature>): string {
  if (features.has('ui')) {
    return `import { routeOutlet, Link } from 'mikata';
import { AppShell, Group } from '@mikata/ui';

export function App() {
  const nav = (
    <Group gap="md">
      <Link class="mkt-anchor" to="/">Home</Link>
      <Link class="mkt-anchor" to="/about">About</Link>
    </Group>
  );
  return (
    <AppShell header={{ size: 56, children: nav }}>
      {routeOutlet()}
    </AppShell>
  );
}
`;
  }
  return `import { routeOutlet, Link } from 'mikata';

export function App() {
  return (
    <div>
      <nav style={{ padding: '1rem', borderBottom: '1px solid #ddd' }}>
        <Link to="/">Home</Link>{' · '}
        <Link to="/about">About</Link>
      </nav>
      <main style={{ padding: '1rem' }}>{routeOutlet()}</main>
    </div>
  );
}
`;
}

function generateSimpleApp(features: Set<Feature>): string {
  return generateDemoModule(features, { exportName: 'App', srcPath: '.', file: 'src/App.tsx' });
}

/**
 * Shared demo content used by the non-router App.tsx, the router Home.tsx and
 * the kit home route. `file` is the path shown in the "edit this" hint. Kit
 * routes also need a default export and set their page title.
 */
function generateDemoModule(
  features: Set<Feature>,
  opts: { exportName: string; srcPath: string; file: string; kit?: boolean }
): string {
  const hasUi = features.has('ui');
  const hasIcons = features.has('icons');
  const hasStore = features.has('store');
  const hasForm = features.has('form');
  const hasI18n = features.has('i18n');
  const hasPersist = features.has('persist');

  const imports: string[] = hasPersist
    ? []
    : [`import { signal } from 'mikata';`];
  if (hasPersist) imports.push(`import { persistedSignal } from '@mikata/persist';`);
  if (hasUi) imports.push(`import { Button, Card, Group, Stack, Text, Title } from '@mikata/ui';`);
  if (hasIcons) imports.push(`import { createIcon, Star } from '@mikata/icons';`);
  if (hasStore) imports.push(`import { createQuery, each } from 'mikata';`);
  if (hasForm) imports.push(`import { ContactForm } from '${opts.srcPath}/ContactForm';`);
  if (hasI18n) imports.push(`import { useI18n } from 'mikata';`, `import type { Messages } from '${opts.srcPath}/i18n';`);

  if (opts.kit) imports.push(`import { useMeta } from '@mikata/kit/head';`);

  const body: string[] = [];
  if (opts.kit) body.push(`  useMeta({ title: 'Home — Mikata Kit' });`);
  body.push(
    hasPersist
      ? `  const [count, setCount] = persistedSignal('count', 0);`
      : `  const [count, setCount] = signal(0);`
  );
  if (hasI18n) body.push(`  const { t } = useI18n<Messages>();`);
  if (hasStore) {
    body.push(`
  const todos = createQuery({
    key: () => 'todos',
    fn: async () => {
      const res = await fetch('https://jsonplaceholder.typicode.com/todos?_limit=3');
      return res.json() as Promise<{ id: number; title: string }[]>;
    },
  });`);
  }

  const titleText = hasI18n ? `{t('greeting', { name: 'World' })}` : `Hello, Mikata${opts.kit ? ' Kit' : ''}!`;
  const introText = hasI18n ? `{t('intro')}` : `Edit ${opts.file} and save to reload.`;

  const sections: string[] = [];
  const icon = `{createIcon(Star, { size: 28${hasUi ? `, color: 'var(--mkt-color-primary-filled)'` : ''} })}`;
  sections.push(
    hasUi
      ? `        <Group>\n${hasIcons ? `          ${icon}\n` : ''}          <Title order={1}>${titleText}</Title>\n        </Group>`
      : `      <h1>${hasIcons ? `${icon} ` : ''}${titleText}</h1>`
  );
  sections.push(hasUi ? `        <Text>${introText}</Text>` : `      <p>${introText}</p>`);

  sections.push(
    hasUi
      ? `        <Card>
          <Stack gap="sm">
            <Text>{\`Count: \${count()}\`}</Text>
            <Group>
              <Button onClick={() => setCount(count() + 1)}>Increment</Button>
              <Button variant="subtle" onClick={() => setCount(0)}>Reset</Button>
            </Group>
          </Stack>
        </Card>`
      : `      <div>\n        <p>Count: {count()}</p>\n        <button onClick={() => setCount(count() + 1)}>Increment</button>{' '}\n        <button onClick={() => setCount(0)}>Reset</button>\n      </div>`
  );

  if (hasStore) {
    const list = `{todos.isLoading() && <p>Loading…</p>}
        {todos.error() && <p style={{ color: 'red' }}>{todos.error()?.message}</p>}
        <ul>{each(() => todos.data() ?? [], (todo) => <li>{todo.title}</li>)}</ul>`;
    const section = `      <section>\n        <h3>Todos (from API)</h3>\n        ${list}\n      </section>`;
    sections.push(hasUi ? `        <Card>\n${indent(section, 4)}\n        </Card>` : section);
  }

  if (hasForm) sections.push(`${hasUi ? '  ' : ''}      <ContactForm />`);

  const wrap = opts.kit
    ? // The layout route supplies the page width and font.
      hasUi
      ? `    <main>\n      <Stack gap="lg">\n${sections.join('\n')}\n      </Stack>\n    </main>`
      : `    <main>\n${sections.join('\n')}\n    </main>`
    : hasUi
    ? `    <main style={{ maxWidth: '720px', margin: '0 auto', padding: '2rem' }}>\n      <Stack gap="lg">\n${sections.join('\n')}\n      </Stack>\n    </main>`
    : `    <main style={{ maxWidth: '720px', margin: '2rem auto', padding: '0 1rem', fontFamily: 'system-ui' }}>\n${sections.join('\n')}\n    </main>`;

  return (
    imports.join('\n') +
    '\n\n' +
    `export ${opts.kit ? 'default ' : ''}function ${opts.exportName}() {\n` +
    body.join('\n') +
    '\n' +
    '  return (\n' +
    wrap +
    '\n  );\n' +
    '}\n'
  );
}

function indent(text: string, by: number): string {
  return text.replace(/^/gm, ' '.repeat(by));
}
