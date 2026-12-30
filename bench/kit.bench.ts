import { bench, describe } from 'vitest';
import { _template } from '@mikata/runtime';
import { routeOutlet, type RouteDefinition } from '@mikata/router';
import { generateManifestModule } from '../packages/kit/src/generate-manifest';
import { scanRoutes, type RouteManifest } from '../packages/kit/src/scan-routes';
import { dispatchApiRoute, type ApiRouteDefinition } from '../packages/kit/src/api';
import { renderRoute } from '../packages/kit/src/server';

let sink = 0;

function makeRouteFiles(groups: number, pagesPerGroup: number): string[] {
  const files = ['_layout.tsx', 'index.tsx', '404.tsx'];
  for (let group = 0; group < groups; group++) {
    files.push(`section-${group}/_layout.tsx`);
    files.push(`section-${group}/index.tsx`);
    for (let page = 0; page < pagesPerGroup; page++) {
      files.push(`section-${group}/page-${page}.tsx`);
      files.push(`section-${group}/users/[id]/posts/${page}.tsx`);
      if (page % 10 === 0) {
        files.push(`section-${group}/api/page-${page}.ts`);
      }
    }
  }
  return files;
}

const mediumFiles = makeRouteFiles(20, 25);
const largeFiles = makeRouteFiles(40, 50);
const mediumApiFiles = new Set(mediumFiles.filter((file) => file.includes('/api/')));
const largeApiFiles = new Set(largeFiles.filter((file) => file.includes('/api/')));
const mediumManifest = scanRoutes(mediumFiles, { apiFiles: mediumApiFiles });
const largeManifest = scanRoutes(largeFiles, { apiFiles: largeApiFiles });

function countManifest(manifest: RouteManifest): number {
  return manifest.routes.length + manifest.layouts.length + manifest.apiRoutes.length;
}

const apiRoutes: ApiRouteDefinition[] = Array.from({ length: 50 }, (_, index) => {
  const mod = {
    GET: ({ params }: { params: Record<string, string> }) =>
      new Response(`ok:${index}:${params.id ?? ''}`),
  };
  return {
    path: `/api/resource-${index}/:id`,
    lazy: async () => mod,
  };
});

const apiUrls = [
  '/api/resource-0/42',
  '/api/resource-24/42',
  '/api/resource-49/42',
  '/api/nonexistent/42',
];

const ssrLayoutMod = {
  default: () => {
    const main = _template('<main></main>').cloneNode(true) as HTMLElement;
    main.appendChild(routeOutlet());
    return main;
  },
};
const ssrLeafMod = {
  default: () => _template('<section><h1>Route Page</h1><p>Content</p></section>').cloneNode(true),
};
const ssrNotFoundMod = {
  default: () => _template('<section><h1>Not Found</h1></section>').cloneNode(true),
};
const ssrRoutes: RouteDefinition[] = [
  {
    path: '/',
    lazy: async () => ssrLayoutMod,
    children: Array.from({ length: 50 }, (_, index) => ({
      path: `/section-${index}`,
      lazy: async () => ssrLayoutMod,
      children: [
        { path: '/', lazy: async () => ssrLeafMod },
        { path: '/items/:id', lazy: async () => ssrLeafMod },
      ],
    })),
  },
];

describe('@mikata/kit', () => {
  bench('scan 1k route files with layouts and API routes', () => {
    const manifest = scanRoutes(mediumFiles, { apiFiles: mediumApiFiles });
    sink = countManifest(manifest);
  });

  bench('scan 4k route files with layouts and API routes', () => {
    const manifest = scanRoutes(largeFiles, { apiFiles: largeApiFiles });
    sink = countManifest(manifest);
  });

  bench('generate manifest module for 1k scanned routes', () => {
    const code = generateManifestModule({
      routesDir: '/app/src/routes',
      manifest: mediumManifest,
      base: '/docs/',
    });
    sink = code.length;
  });

  bench('generate manifest module for 4k scanned routes', () => {
    const code = generateManifestModule({
      routesDir: '/app/src/routes',
      manifest: largeManifest,
      base: '/docs/',
    });
    sink = code.length;
  });

  bench('dispatchApiRoute across 50 routes 200 times', async () => {
    let matched = 0;
    for (let i = 0; i < 200; i++) {
      const url = apiUrls[i % apiUrls.length]!;
      const req = new Request(`http://localhost${url}`);
      const res = await dispatchApiRoute(url, 'GET', apiRoutes, req);
      if (res) matched++;
    }
    sink = matched;
  });

  bench('renderRoute across 50 nested routes', async () => {
    const res = await renderRoute(ssrRoutes, {
      url: '/section-25/items/42',
      notFound: async () => ssrNotFoundMod,
      csrf: { secret: 'bench-secret' },
    });
    sink = res.html.length;
  });
});

void sink;
