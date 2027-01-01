/**
 * Runtime helpers emitted by `@mikata/compiler` when `generate: 'ssr'` is enabled.
 *
 * All exports are prefixed with `_` (compiler internals). Rendered elements
 * return a branded `_SSRHtml` wrapper so `_ssrInsert` can distinguish trusted
 * compiled markup from untrusted user strings (which are HTML-escaped).
 */

import { _attributeValue, _svgAttributeName } from '@mikata/runtime';
import { isSafeStyleValue, isValidAttributeName, SDocumentFragment, SElement, SHtml, type SNode } from './dom-shim';
import { escapeAttr, escapeText, markSelected, serializeNode, textareaText } from './serialize';

const SSR_HTML_BRAND = Symbol.for('mikata:ssr-html');

export interface _SSRHtml {
  readonly [SSR_HTML_BRAND]: true;
  readonly t: string;
  toString(): string;
}

class SSRHtml extends SHtml implements _SSRHtml {
  readonly [SSR_HTML_BRAND] = true as const;
}

export function _isSSRHtml(value: unknown): value is _SSRHtml {
  return (
    value !== null &&
    typeof value === 'object' &&
    (value as { [SSR_HTML_BRAND]?: unknown })[SSR_HTML_BRAND] === true
  );
}

/** Wrap a trusted compiler-emitted HTML string as an `_SSRHtml` fragment. */
export function _ssr(html: string): _SSRHtml {
  return new SSRHtml(html);
}

/**
 * Like `_ssr`, for a fragment with several children. The runtime puts a slot around
 * one that is the root of a branch or row, and it counts the nodes for that.
 */
export function _ssrFragment(html: string): _SSRHtml | SNode {
  if (!marksSlots) return _ssr(html);
  const fragment = new SDocumentFragment();
  fragment.appendChild(new SSRHtml(html));
  fragment.appendChild(new SSRHtml(''));
  return fragment;
}

/** Escape a dynamic text expression for SSR string output. */
export function _ssrEscape(value: unknown): string {
  if (value == null || typeof value === 'boolean') return '';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return escapeText(value);
  if (_isSSRHtml(value)) return value.t;
  return escapeText(String(value));
}

/** Whether to write which nodes belong to which slot, which only hydration needs. */
let marksSlots = true;

/** Run `render` without marks for hydration. It must not be async. */
export function withoutSlotMarks<T>(render: () => T): T {
  const previous = marksSlots;
  marksSlots = false;
  try {
    return render();
  } finally {
    marksSlots = previous;
  }
}

/** The attribute of an element with slots, that tells hydration to look for their marks. */
export function _ssrSlots(): string {
  return marksSlots ? ' data-mkt-slots' : '';
}

/**
 * Like `_ssrInsert`, for a child with siblings. The template of the client has one
 * node for it, so what it renders is written as one, as `createPositionSlot` and
 * `markEmptySlot` in the runtime do.
 */
export function _ssrSlot(value: unknown, parentTag?: string): string {
  while (typeof value === 'function') value = (value as () => unknown)();
  const html = _ssrInsert(value, parentTag);
  if (!marksSlots) return html;
  if (!html) return '<!--slot-->';
  // One element is one node. So is a branch that has a slot already.
  if (value instanceof SElement) return html;
  return `<!--mkt-slot-->${html}<!--/mkt-slot-->`;
}

/** The HTML of `node` in a parent that decides how the slots of the runtime are written. */
function serializeIn(tag: string, node: SNode): string {
  const parent = new SElement(tag);
  parent.appendChild(node);
  let out = '';
  for (const child of parent.childNodes) out += serializeNode(child);
  return out;
}

/**
 * Render a general dynamic child (text, array, signal/getter, `_SSRHtml`, or `SNode`).
 * `parentTag` is there if its parent cannot contain a `<mkt-slot>`.
 */
export function _ssrInsert(value: unknown, parentTag?: string): string {
  while (typeof value === 'function') {
    value = (value as () => unknown)();
  }
  if (value == null || typeof value === 'boolean') return '';
  if (typeof value === 'string') return escapeText(value);
  if (typeof value === 'number') return String(value);
  if (_isSSRHtml(value)) return value.t;
  if (Array.isArray(value)) {
    let out = '';
    for (let i = 0; i < value.length; i++) {
      out += _ssrInsert(value[i], parentTag);
    }
    return out;
  }
  if (typeof value === 'object' && 'nodeType' in value) {
    return parentTag ? serializeIn(parentTag, value as SNode) : serializeNode(value as SNode);
  }
  return escapeText(String(value));
}

function resolveSSRClass(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    let out = '';
    for (let i = 0; i < value.length; i++) {
      const part = resolveSSRClass(value[i]);
      if (part) out = out ? `${out} ${part}` : part;
    }
    return out;
  }
  if (typeof value === 'object') {
    let out = '';
    const record = value as Record<string, unknown>;
    for (const k in record) {
      if (record[k]) out = out ? `${out} ${k}` : k;
    }
    return out;
  }
  return '';
}

/** Emit a ` class="..."` attribute fragment (or empty string if empty). */
export function _ssrClass(value: unknown): string {
  const cls = resolveSSRClass(value);
  return cls ? ` class="${escapeAttr(cls)}"` : '';
}

const INVALID_STYLE_NAME = /[;:{}\s]/;
const MAX_KEBAB_CACHE = 512;
const KEBAB_CACHE = new Map<string, string>();

/** CSS name of a style property, or an empty string if `prop` can't be one. */
function stylePropertyName(prop: string): string {
  if (prop.charCodeAt(0) === 45) return INVALID_STYLE_NAME.test(prop) ? '' : prop; // `--*`
  let cached = KEBAB_CACHE.get(prop);
  if (cached !== undefined) return cached;
  cached = INVALID_STYLE_NAME.test(prop) ? '' : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
  if (KEBAB_CACHE.size >= MAX_KEBAB_CACHE) KEBAB_CACHE.clear();
  KEBAB_CACHE.set(prop, cached);
  return cached;
}

/** Emit a ` style="..."` attribute fragment from a string or style object. */
export function _ssrStyle(value: unknown): string {
  const css = styleText(value);
  return css && ` style="${escapeAttr(css)}"`;
}

function styleText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value !== null && typeof value === 'object') {
    let css = '';
    const record = value as Record<string, unknown>;
    for (const k in record) {
      const v = record[k];
      if (v == null || v === false) continue;
      const name = stylePropertyName(k);
      const text = String(v);
      if (!name || !isSafeStyleValue(text)) continue;
      const decl = `${name}: ${text};`;
      css = css ? `${css} ${decl}` : decl;
    }
    return css;
  }
  return '';
}

const SSR_ATTR_NAMES: Record<string, string> = {
  className: 'class',
  htmlFor: 'for',
  defaultValue: 'value',
  defaultChecked: 'checked',
  acceptCharset: 'accept-charset',
  httpEquiv: 'http-equiv',
};

function isEventPropName(key: string): boolean {
  if (key.length < 3 || key.charCodeAt(0) !== 111 || key.charCodeAt(1) !== 110) return false;
  const c2 = key.charCodeAt(2);
  if (c2 >= 65 && c2 <= 90) return true;
  if (c2 < 97 || c2 > 122) return false;
  for (let i = 3; i < key.length; i++) {
    const c = key.charCodeAt(i);
    if (c < 97 || c > 122) return false;
  }
  return true;
}

/** Emit a single HTML attribute fragment (or empty string if omitted/unsafe). */
export function _ssrAttr(name: string, value: unknown): string {
  if (
    name === 'children' ||
    name === 'ref' ||
    name === 'key' ||
    name === 'innerHTML' ||
    name === 'textContent' ||
    name === 'innerText' ||
    name === 'indeterminate' ||
    isEventPropName(name)
  ) {
    return '';
  }
  if (name === 'class' || name === 'className') return _ssrClass(value);
  if (name === 'style') return _ssrStyle(value);
  value = _attributeValue(name, value);
  if (value == null || value === false) return '';
  const attrName = Object.hasOwn(SSR_ATTR_NAMES, name) ? SSR_ATTR_NAMES[name]! : name;
  if (!isValidAttributeName(attrName)) return '';
  if (value === true) return ` ${attrName}`;
  return ` ${attrName}="${escapeAttr(String(value))}"`;
}

/**
 * Emit HTML attribute fragments for a JSX `{...spread}` object. `svg` is whether
 * it is on an SVG element, whose attributes can have another name in JSX.
 */
export function _ssrSpread(props: Record<string, unknown> | null | undefined, svg = false): string {
  if (!props || typeof props !== 'object') return '';
  let out = '';
  for (const k in props) {
    out += _ssrAttr(svg ? _svgAttributeName(k) : k, props[k]);
  }
  return out;
}

type Attributes = Record<string, unknown> | null | undefined;

/**
 * The last attribute of each name, where the HTML parser would take the first. But
 * a default does not replace a value.
 */
function mergeAttributes(svg: boolean, sources: Attributes[]): Map<string, [name: string, value: unknown]> {
  const attributes = new Map<string, [name: string, value: unknown]>();
  const values = new Set<string>();
  for (const source of sources) {
    for (const key in source) {
      const name = svg ? _svgAttributeName(key) : key;
      let attribute = Object.hasOwn(SSR_ATTR_NAMES, name) ? SSR_ATTR_NAMES[name]! : name;
      // HTML takes `tabIndex` and `tabindex` for the same.
      if (!svg) attribute = attribute.toLowerCase();
      if (name !== 'defaultValue' && name !== 'defaultChecked') values.add(attribute);
      else if (values.has(attribute)) continue;
      attributes.set(attribute, [name, source[key]]);
    }
  }
  return attributes;
}

function writeAttributes(attributes: Map<string, [name: string, value: unknown]>): string {
  let out = '';
  for (const [name, value] of attributes.values()) out += _ssrAttr(name, value);
  return out;
}

/** All attributes of an element with a spread, from objects of them in the order of the source. */
export function _ssrAttrs(svg: boolean, ...sources: Attributes[]): string {
  return writeAttributes(mergeAttributes(svg, sources));
}

/**
 * The rest of a `<textarea>` after its fixed attributes, up to its end tag. Its
 * value is its text. `content` is the HTML of its children, for when it has none.
 */
export function _ssrTextarea(content: string, ...sources: Attributes[]): string {
  const attributes = mergeAttributes(false, sources);
  const value = attributes.get('value')?.[1];
  attributes.delete('value');
  return `${writeAttributes(attributes)}>${textareaText(value == null ? content : escapeText(value))}`;
}

/** Like `_ssrTextarea`, for a `<select>`, whose value is on its options. */
export function _ssrSelect(content: string, ...sources: Attributes[]): string {
  const attributes = mergeAttributes(false, sources);
  const value = attributes.get('value')?.[1];
  attributes.delete('value');
  return `${writeAttributes(attributes)}>${value == null ? content : markSelected(content, value)}`;
}

/** Invoke a component function directly in SSR string-emitter mode. */
export function _ssrComponent<P>(
  component: (props: P) => unknown,
  props: P,
): unknown {
  return component(props);
}

/** Merge props objects while preserving reactive getters in SSR string-emitter mode. */
export function _ssrMergeProps(
  ...sources: Array<Record<string, unknown> | null | undefined>
): Record<string, unknown> {
  const target: Record<string, unknown> = {};
  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    if (!src) continue;
    const descriptors = Object.getOwnPropertyDescriptors(src);
    Object.defineProperties(target, descriptors);
  }
  return target;
}
