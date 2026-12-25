/**
 * Type-level tests for ExtractParams, PathParams, InferSearchSchema and typed
 * navigate. `expectTypeOf` does nothing at runtime, so vitest alone always
 * passes; `pnpm typecheck` checks this file through `tsconfig.types.json`.
 */

import { describe, it, expectTypeOf } from 'vitest';
import type { routeOutlet } from '../src/outlet';
import { searchParam } from '../src/search-params';
import type {
  ExtractParams,
  PathParams,
  InferSearchSchema,
  NavigateTarget,
  Router,
  RouterOptions,
  RouteDefinition,
} from '../src/types';

describe('ExtractParams<P>', () => {
  it('extracts a single param', () => {
    expectTypeOf<ExtractParams<'/users/:id'>>().toEqualTypeOf<'id'>();
  });

  it('extracts multiple params', () => {
    expectTypeOf<
      ExtractParams<'/users/:id/posts/:postId'>
    >().toEqualTypeOf<'id' | 'postId'>();
  });

  it('yields never for paths without params', () => {
    expectTypeOf<ExtractParams<'/about'>>().toEqualTypeOf<never>();
  });
});

describe('PathParams<P>', () => {
  it('yields a keyed record for paths with params', () => {
    expectTypeOf<PathParams<'/users/:id'>>().toEqualTypeOf<{ id: string }>();
    expectTypeOf<PathParams<'/users/:id/posts/:postId'>>().toEqualTypeOf<{
      id: string;
      postId: string;
    }>();
  });

  it('falls back to an open record when no params are declared', () => {
    expectTypeOf<PathParams<'/about'>>().toEqualTypeOf<Record<string, string>>();
  });
});

describe('RouteDefinition search', () => {
  it('accepts every searchParam kind', () => {
    const search = {
      tab: searchParam.string('home'),
      page: searchParam.number(1),
      active: searchParam.boolean(false),
      kind: searchParam.enum(['a', 'b'] as const, 'a'),
      filters: searchParam.json<string[]>([]),
    };
    const route: RouteDefinition = { path: '/', search };
    expectTypeOf(route.search).not.toBeAny();
  });
});

describe('InferSearchSchema<T>', () => {
  it('recovers each field type from its SearchParamDef', () => {
    const schema = {
      tab: searchParam.string('home'),
      page: searchParam.number(1),
      active: searchParam.boolean(false),
      kind: searchParam.enum(['a', 'b'] as const, 'a'),
    };
    type S = InferSearchSchema<typeof schema>;
    expectTypeOf<S>().toEqualTypeOf<{
      tab: string;
      page: number;
      active: boolean;
      kind: 'a' | 'b';
    }>();
  });
});

describe('NavigateTarget<P> typing', () => {
  it('requires the declared params when path is a literal', () => {
    type T = NavigateTarget<'/users/:id'>;
    // Valid - params shape matches path.
    const ok: T = { path: '/users/:id', params: { id: 1 } };
    expectTypeOf(ok).toMatchTypeOf<T>();

    // A string target is always allowed.
    const asString: T = '/users/42';
    expectTypeOf(asString).toMatchTypeOf<T>();
  });

  it('Router.navigate preserves param typing via its generic', () => {
    type NavFn = Router['navigate'];
    // Type-only: exercises both target forms. Never invoked.
    const _compileCheck = (nav: NavFn): void => {
      nav({ path: '/users/:id', params: { id: 7 } });
      nav('/about');
    };
    expectTypeOf(_compileCheck).toBeFunction();
  });
});

it('exposes only implemented outlet options', () => {
  expectTypeOf<Parameters<typeof routeOutlet>>().toEqualTypeOf<[]>();
  expectTypeOf<'transition' extends keyof RouterOptions ? true : false>().toEqualTypeOf<false>();
  expectTypeOf<'transition' extends keyof RouteDefinition ? true : false>().toEqualTypeOf<false>();
});
