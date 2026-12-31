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

  it('expands hydrated category groups when toggled and keeps Typography grouped with categories', () => {
    const staticFile = resolve(process.cwd(), 'dist/static', 'ui/components/index.html');
    const root = document.createElement('div');
    document.body.append(root);
    const router = createTestRouter(
      [{ path: '*', component: () => document.createElement('div') }],
      '/ui/components',
    );
    const makeView = () => () => <WithRouter router={router} render={() => <Sidebar />} />;

    try {
      let html: string;
      if (existsSync(staticFile)) {
        const full = readFileSync(staticFile, 'utf8');
        const match = full.match(/<aside[^>]*class="docs-sidebar"[\s\S]*?<\/aside>/);
        if (!match) throw new Error(`Could not find sidebar in ${staticFile}`);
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

        // Only "All components" should be active on /ui/components — not Typography.
        const currentLinks = Array.from(root.querySelectorAll('a[aria-current="page"]'))
          .map((a) => a.textContent?.trim());
        expect(currentLinks).toEqual(['All components']);

        // Typography should sit with the other component categories, before All components and UI utilities.
        const uiSection = Array.from(root.querySelectorAll('.docs-sidebar-section'))
          .find((el) => el.querySelector('.docs-sidebar-title')?.textContent?.trim() === 'UI')!;
        const topLevelLabels = Array.from(
          uiSection.querySelectorAll(':scope > ul > li > a, :scope > ul > li > .docs-sidebar-group-row > a'),
        ).map((a) => a.textContent?.trim());
        expect(topLevelLabels.indexOf('Typography')).toBeGreaterThan(topLevelLabels.indexOf('Actions'));
        expect(topLevelLabels.indexOf('Typography')).toBeLessThan(topLevelLabels.indexOf('All components'));
        expect(topLevelLabels.indexOf('All components')).toBeLessThan(topLevelLabels.indexOf('UI utilities'));

        // Clicking a collapsed category caret after hydration must mount its nested component subpages.
        const actionsToggle = root.querySelector<HTMLButtonElement>(
          'button[aria-label="Toggle Actions components"]',
        )!;
        const actionsGroup = actionsToggle.closest('.docs-sidebar-group')!;
        expect(actionsGroup.querySelector('.docs-sidebar-children')).toBeNull();
        actionsToggle.click();
        flushSync();
        const actionLinks = Array.from(actionsGroup.querySelectorAll('.docs-sidebar-children a'))
          .map((a) => a.textContent?.trim());
        expect(actionLinks).toContain('Button');

        const typoToggle = root.querySelector<HTMLButtonElement>(
          'button[aria-label="Toggle Typography components"]',
        )!;
        const typoGroup = typoToggle.closest('.docs-sidebar-group')!;
        typoToggle.click();
        flushSync();
        const typoLinks = Array.from(typoGroup.querySelectorAll('.docs-sidebar-children a'))
          .map((a) => a.textContent?.trim());
        expect(typoLinks).toContain('Text');
        expect(typoLinks).toContain('Title');
      } finally {
        detach();
      }
    } finally {
      root.remove();
    }
  });

  it('reactively updates UIComponentsGallery category filter on search param navigation', async () => {
    const prevRO = globalThis.ResizeObserver;
    if (typeof prevRO === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    }
    const root = document.createElement('div');
    document.body.append(root);
    const router = createTestRouter(
      [{ path: '*', component: () => document.createElement('div') }],
      '/ui/components',
    );
    const dispose = render(() => <WithRouter router={router} render={() => <UIComponentsGallery />} />, root);
    try {
      flushSync();
      const totalCards = root.querySelectorAll('.component-card').length;
      expect(totalCards).toBeGreaterThan(20);

      await router.navigate('/ui/components?category=Typography');
      flushSync();
      const typoCards = root.querySelectorAll('.component-card').length;
      expect(typoCards).toBe(10);
      const activePill = root.querySelector('.gallery-pill[data-active="true"]');
      expect(activePill?.textContent?.trim()).toBe('Typography');

      await router.navigate('/ui/components');
      flushSync();
      expect(root.querySelectorAll('.component-card').length).toBe(totalCards);
      expect(root.querySelector('.gallery-pill[data-active="true"]')?.textContent?.trim()).toBe('All');
    } finally {
      dispose();
      root.remove();
      if (typeof prevRO === 'undefined') {
        delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
      }
    }
  });
});
