import { afterAll, bench, describe } from 'vitest';
import { JSDOM } from 'jsdom';
import { createScope, flushSync } from '@mikata/reactivity';
import { matchRouteTree } from '../packages/router/src/matching';
import { normalizeRoutes } from '../packages/router/src/route-definition';
import { parseSearchParams } from '../packages/router/src/search-params';
import {
  createMemoryHistory,
  createRouter,
  Link,
  provideRouter,
  searchParam,
  type RouteDefinition,
} from '@mikata/router';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.DocumentFragment = dom.window.DocumentFragment;

let sink: unknown;

function page() {
  return document.createElement('div');
}

const rawRoutes: RouteDefinition[] = [
  { path: '/', component: page },
  {
    path: '/users',
    component: page,
    children: [
      { path: '/', component: page },
      { path: '/:id', component: page },
      {
        path: '/:id/posts',
        component: page,
        children: [
          { path: '/', component: page },
          { path: '/:postId', component: page },
          { path: '/:postId/comments/:commentId', component: page },
        ],
      },
    ],
  },
  {
    path: '/teams',
    component: page,
    children: Array.from({ length: 50 }, (_, index) => ({
      path: `/team-${index}`,
      component: page,
    })),
  },
  { path: '/files/*', component: page },
  { path: '/settings/profile', component: page },
];

const routes = normalizeRoutes(rawRoutes);

const navRouter = createRouter({
  routes: rawRoutes,
  history: createMemoryHistory('/'),
  scrollBehavior: false,
});

const linkRouter = createRouter({
  routes: rawRoutes,
  history: createMemoryHistory('/teams/team-0'),
  scrollBehavior: false,
});
const linkNav = document.createElement('nav');
const linkScope = createScope(() => {
  provideRouter(linkRouter);
  for (let i = 0; i < 100; i++) {
    const to = i < 50 ? `/teams/team-${i}` : `/users/${i}/posts/${i * 2}`;
    linkNav.appendChild(Link({ to, activeClass: 'active', children: `Link ${i}` }));
  }
});
flushSync();

const paths = [
  '/',
  '/users',
  '/users/42',
  '/users/42/posts',
  '/users/42/posts/99',
  '/users/42/posts/99/comments/123',
  '/teams/team-0',
  '/teams/team-24',
  '/teams/team-49',
  '/files/a/b/c/d',
  '/settings/profile',
];

const query = '?page=5&q=compiler&showArchived=true&sort=updated&filters=%7B%22tag%22%3A%22core%22%7D';
const searchSchema = {
  page: searchParam.number(1),
  q: searchParam.string(''),
  showArchived: searchParam.boolean(false),
  sort: searchParam.enum(['created', 'updated', 'title'] as const, 'created'),
  filters: searchParam.json<{ tag: string }>({ tag: 'all' }),
};

describe('@mikata/router', () => {
  bench('match nested/static route set 1k times', () => {
    let matched = 0;
    for (let i = 0; i < 1_000; i++) {
      const result = matchRouteTree(paths[i % paths.length], routes);
      if (result) matched += result.length;
    }
    sink = matched;
  });

  bench('parse common search params schema 10k times', () => {
    let total = 0;
    for (let i = 0; i < 10_000; i++) {
      const result = parseSearchParams(query, searchSchema);
      total += result.page as number;
      total += (result.q as string).length;
      total += result.showArchived ? 1 : 0;
      total += (result.filters as { tag: string }).tag.length;
    }
    sink = total;
  });

  bench('navigate between nested routes 200 times', async () => {
    let committed = 0;
    for (let i = 0; i < 200; i++) {
      const res = await navRouter.navigate(paths[i % paths.length]!);
      if (res.status === 'committed') committed++;
    }
    sink = committed;
  });

  bench('navigate with 100 mounted Link components 50 times', async () => {
    for (let i = 0; i < 50; i++) {
      await linkRouter.navigate(`/teams/team-${i % 50}`);
      flushSync();
    }
    sink = linkNav.childNodes.length;
  });
});

afterAll(() => {
  linkScope.dispose();
  navRouter.dispose();
  linkRouter.dispose();
});

void sink;
