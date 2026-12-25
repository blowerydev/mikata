/**
 * @mikata/kit — meta-framework for Mikata.
 *
 * Main entry, meant for `vite.config.ts`: the Vite plugin plus the route
 * scanner and module generators. Runtime APIs live on sub-entries:
 *
 *   src/entry-client.tsx  →  `@mikata/kit/client`   (mount)
 *   src/entry-server.tsx  →  `@mikata/kit/server`   (renderRoute)
 *   route modules         →  `@mikata/kit/loader`, `/action`, `/form`, ...
 */
export { default as mikataKit } from './plugin';
export type { MikataKitOptions } from './plugin';
export type { ColorSchemeInitOptions, PreHydrationScript } from './html-setup';
export type { RouteManifest, RouteManifestEntry, NavEntry } from './scan-routes';

export { scanRoutes, extractNavExport } from './scan-routes';
export { generateManifestModule } from './generate-manifest';
export { generateNavModule } from './generate-nav';
