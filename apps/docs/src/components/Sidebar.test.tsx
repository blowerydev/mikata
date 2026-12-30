import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { flushSync } from '@mikata/reactivity';
import { hydrate, render } from '@mikata/runtime';
import { createTestRouter, provideRouter, type Router } from '@mikata/router';
import { readComponentDocs } from '../../ui-props';

vi.mock('virtual:ui-components', () => {
  const groups = readComponentDocs(resolve(process.cwd(), '../../packages/ui/src'));
  return { componentGroups: groups };
});

vi.mock('virtual:mikata-nav', async () => {
  const { resolve } = await import('node:path');
  const { collectRouteNav } = await import('../../generate-llms');
  const { PACKAGE_DOCS } = await import('../../package-docs');
  const routes = collectRouteNav(resolve(process.cwd(), 'src/routes'));
  const nav = [
    ...routes,
    ...PACKAGE_DOCS.map((pkg, i) => ({
      path: `/packages/${pkg.slug}`,
      title: pkg.title,
      section: 'Packages',
      order: i + 1,
    })),
  ];
  return { nav, default: nav };
});

import { Sidebar } from './Sidebar';
import ComponentDetailPage, { getStaticPaths } from '../routes/ui/components/[component]';
import UIComponentsGallery from '../routes/ui/components/index';

function hydrateFromPrerenderOrRender(
  staticRelPath: string,
  selector: RegExp,
  makeView: () => () => Node,
) {
  const staticFile = resolve(process.cwd(), 'dist/static', staticRelPath);
  const root = document.createElement('div');
  document.body.append(root);
  try {
    let html: string;
    if (existsSync(staticFile)) {
      const full = readFileSync(staticFile, 'utf8');
      const match = full.match(selector);
      if (!match) throw new Error(`Could not find ${selector} in ${staticFile}`);
      html = match[0];
    } else {
      const dispose = render(makeView(), root);
      flushSync();
      html = root.innerHTML.replaceAll('<!---->', '');
      dispose();
    }

    root.innerHTML = html;
    const detach = hydrate(makeView(), root);
    try {
      flushSync();
      return root.innerHTML;
    } finally {
      detach();
    }
  } finally {
    root.remove();
  }
}

function WithRouter(props: { router: Router; render: () => Node }) {
  provideRouter(props.router);
  return props.render();
}

describe('Docs hydration against prerendered HTML', () => {
  it.each([
    ['/routing/kit', 'routing/kit/index.html'],
    ['/ui/inputs', 'ui/inputs/index.html'],
    ['/ui/components/password-input', 'ui/components/password-input/index.html'],
  ])('hydrates Sidebar cleanly on %s', (routePath, staticRel) => {
    const html = hydrateFromPrerenderOrRender(
      staticRel,
      /<aside[^>]*class="docs-sidebar"[\s\S]*?<\/aside>/,
      () => {
        const router = createTestRouter(
          [{ path: '*', component: () => document.createElement('div') }],
          routePath,
        );
        return () => <WithRouter router={router} render={() => <Sidebar />} />;
      },
    );
    expect(html).toContain('docs-sidebar-group');
    expect(html).toContain('Typography');
  });

  it('hydrates every ComponentDetailPage cleanly', async () => {
    const paths = await getStaticPaths();
    const failures: string[] = [];
    for (const { component: slug } of paths) {
      try {
        const html = hydrateFromPrerenderOrRender(
          `ui/components/${slug}/index.html`,
          /<article[^>]*class="comp-detail"[\s\S]*?<\/article>/,
          () => {
            const router = createTestRouter(
              [{ path: '/ui/components/:component', component: () => document.createElement('div') }],
              `/ui/components/${slug}`,
            );
            return () => <WithRouter router={router} render={() => <ComponentDetailPage />} />;
          },
        );
        if (!html.includes('comp-playground-slot')) {
          failures.push(`${slug}: missing playground slot`);
        }
      } catch (err) {
        failures.push(`${slug}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    expect(failures).toEqual([]);
  }, 30000);

  it('hydrates UIComponentsGallery cleanly', () => {
    const html = hydrateFromPrerenderOrRender(
      'ui/components/index.html',
      /<article>[\s\S]*?<\/article>/,
      () => {
        const router = createTestRouter(
          [{ path: '*', component: () => document.createElement('div') }],
          '/ui/components',
        );
        return () => <WithRouter router={router} render={() => <UIComponentsGallery />} />;
      },
    );
    expect(html).toContain('component-card-grid');
  });
});
