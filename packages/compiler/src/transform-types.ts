import type { types as BabelTypes, NodePath } from '@babel/core';

export type Scope = NonNullable<NodePath['scope']>;
export type Binding = NonNullable<ReturnType<Scope['getBinding']>>;

export const RUNTIME_MODULE = '@mikata/runtime';
export const REACTIVITY_MODULE = '@mikata/reactivity';
export const SERVER_MODULE = '@mikata/server';
export const PUBLIC_RUNTIME_MODULES = new Set([RUNTIME_MODULE, 'mikata']);

/**
 * Helpers whose callback parameters are usually plain values: a member read on
 * one (`row.id`) only becomes an effect if it turns out to read something reactive.
 */
export const STATIC_CALLBACK_CALLEES = new Set([
  'each',
  'show',
  'switchMatch',
  'For',
]);

export const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'source', 'track', 'wbr',
]);

/**
 * Elements whose content is plain text for the HTML parser, so that a `<!>` in
 * the template would be text as well.
 */
export const TEXT_ONLY_ELEMENTS = new Set(['title', 'textarea', 'style', 'script']);

/** As in the server's `serialize.ts`. */
export const NO_SLOT_PARENTS = new Set([
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup', 'select', 'optgroup', 'option',
  'picture', 'audio', 'video', 'object', 'details', 'fieldset', 'head',
]);

export const DELEGATED_EVENTS = new Set([
  'beforeinput', 'click', 'dblclick', 'contextmenu', 'focusin', 'focusout',
  'input', 'keydown', 'keyup', 'mousedown', 'mousemove', 'mouseout',
  'mouseover', 'mouseup', 'pointerdown', 'pointermove', 'pointerout',
  'pointerover', 'pointerup', 'touchend', 'touchmove', 'touchstart',
]);

export interface TemplateDecl {
  name: string;
  html: string;
  /** Whether the root is an SVG element other than `<svg>`. */
  svg: boolean;
  /** The attributes that are set later: `[position of the element, names]`. */
  dynamic: [number, string][];
}

export interface PluginOptions {
  /** Label signals and computeds with their binding name (default: true). */
  labels?: boolean;
  /** Output target: `'dom'` (default) emits DOM templates; `'ssr'` emits escaped HTML string concatenation. */
  generate?: 'dom' | 'ssr';
  /** Module specifier for compiled runtime helpers (default: '@mikata/runtime'). */
  runtimeImportSource?: string;
  /** Module specifier for compiled reactivity helpers (default: '@mikata/reactivity'). */
  reactivityImportSource?: string;
  /** Module specifier for compiled SSR helpers (default: '@mikata/server'). */
  serverImportSource?: string;
}

export interface PluginState {
  opts: PluginOptions;
  runtimeImports: Set<string>;
  reactivityImports: Set<string>;
  serverImports: Set<string>;
  templateCount: number;
  templateDeclarations: TemplateDecl[];
  /** SVG elements with a tag that HTML has too. */
  sharedSvgElements: WeakSet<BabelTypes.JSXElement>;
}

export type Plan =
  | ElementPlan
  | { kind: 'text'; text: string }
  /** With `item`, only a list item in it may be reactive (see `needsOnlyItem`). */
  | { kind: 'dynamic'; expr: BabelTypes.Expression; reactive: boolean; item?: boolean; bakeText?: boolean }
  | { kind: 'node'; expr: BabelTypes.Expression };

export interface ElementPlan {
  kind: 'element';
  tag: string;
  /** Whether it is an SVG element, `<svg>` included. */
  svg: boolean;
  bakedAttrs: Array<[string, string]>;
  deferredOps: DeferredOp[];
  children: Plan[];
}

export type DeferredOp =
  | { kind: 'event'; eventName: string; expr: BabelTypes.Expression }
  | { kind: 'reactive-attr'; name: string; expr: BabelTypes.Expression; item?: boolean }
  | { kind: 'runtime-attr'; name: string; expr: BabelTypes.Expression }
  /** Only on elements with a spread: an attribute in `bakedAttrs`, or a `false` one, at its place in the source. */
  | { kind: 'fixed-attr'; name: string; expr: BabelTypes.Expression }
  | { kind: 'ref'; expr: BabelTypes.Expression }
  | { kind: 'spread'; expr: BabelTypes.Expression };
