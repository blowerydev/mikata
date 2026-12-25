/// <reference types="vite/client" />

declare module 'virtual:mikata-routes' {
  import type { RouteDefinition } from '@mikata/router';
  import type { ApiRouteDefinition } from '@mikata/kit/api';
  const routes: readonly RouteDefinition[];
  export default routes;
  export { routes };
  export const notFound:
    | (() => Promise<{ default: (props: Record<string, unknown>) => Node | null }>)
    | undefined;
  export const apiRoutes: readonly ApiRouteDefinition[];
  export const base: string | undefined;
}
