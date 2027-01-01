/**
 * Type-level tests for the JSX attributes. `expectTypeOf` does nothing at runtime,
 * so vitest alone always passes; `pnpm typecheck` checks this file through
 * `tsconfig.types.json`.
 */
import { describe, expectTypeOf, it } from 'vitest';
import type { HTMLAttributes, SVGAttributes } from '../src/jsx';

describe('children', () => {
  it('may be anything in SVG elements, as in HTML ones', () => {
    expectTypeOf<SVGAttributes['children']>().toEqualTypeOf<unknown>();
    expectTypeOf<SVGAttributes['children']>().toEqualTypeOf<HTMLAttributes['children']>();
    expectTypeOf<[string, () => number, null]>().toMatchTypeOf<SVGAttributes['children']>();
  });
});
