/**
 * Global JSX namespace declaration for Mikata.
 *
 * Not part of the published package. Projects get JSX type checking
 * through the import source instead, in tsconfig.json:
 *   {
 *     "compilerOptions": {
 *       "jsx": "preserve",
 *       "jsxImportSource": "@mikata/runtime"
 *     }
 *   }
 */
import type { JSX as MikataJSX } from './src/jsx';

declare global {
  namespace JSX {
    type Element = MikataJSX.Element;
    interface ElementChildrenAttribute extends MikataJSX.ElementChildrenAttribute {}
    interface IntrinsicElements extends MikataJSX.IntrinsicElements {}
  }
}

export {};
