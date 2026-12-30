import type { types as BabelTypes, NodePath } from '@babel/core';

export type Scope = NonNullable<NodePath['scope']>;
export type Binding = NonNullable<ReturnType<Scope['getBinding']>>;

export const RUNTIME_MODULE = '@mikata/runtime';
export const REACTIVITY_MODULE = '@mikata/reactivity';
export const SERVER_MODULE = '@mikata/server';
export const PUBLIC_RUNTIME_MODULES = new Set([RUNTIME_MODULE, 'mikata']);

/**
 * Helpers whose callback parameters are treated as plain values: a member
 * read on one (`row.id`) compiles to a one-time read, not an effect.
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

export const DELEGATED_EVENTS = new Set([
  'beforeinput', 'click', 'dblclick', 'contextmenu', 'focusin', 'focusout',
  'input', 'keydown', 'keyup', 'mousedown', 'mousemove', 'mouseout',
  'mouseover', 'mouseup', 'pointerdown', 'pointermove', 'pointerout',
  'pointerover', 'pointerup', 'touchend', 'touchmove', 'touchstart',
]);

export interface TemplateDecl {
  name: string;
  html: string;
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
}

export type Plan =
  | ElementPlan
  | { kind: 'text'; text: string }
  | { kind: 'dynamic'; expr: BabelTypes.Expression; reactive: boolean; bakeText?: boolean }
  | { kind: 'node'; expr: BabelTypes.Expression };

export interface ElementPlan {
  kind: 'element';
  tag: string;
  bakedAttrs: Array<[string, string]>;
  deferredOps: DeferredOp[];
  children: Plan[];
}

export type DeferredOp =
  | { kind: 'event'; eventName: string; expr: BabelTypes.Expression }
  | { kind: 'reactive-attr'; name: string; expr: BabelTypes.Expression }
  | { kind: 'runtime-attr'; name: string; expr: BabelTypes.Expression }
  | { kind: 'ref'; expr: BabelTypes.Expression }
  | { kind: 'spread'; expr: BabelTypes.Expression };
