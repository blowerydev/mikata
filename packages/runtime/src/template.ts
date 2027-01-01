/**
 * Compiled JSX templates: parse each unique static skeleton once and
 * clone it per instance (or adopt the server node during hydration).
 */

import { hydration, isHydrating } from './hydration';
import type { TemplateCheck } from './hydrate-template';

/** What hydration has to know of a template. */
export interface Template {
  root: Node;
  dynamic: Record<number, string>;
  clone: () => Node;
  /** Made from the others when it is first hydrated. */
  check?: TemplateCheck;
}

/** Parsed roots by HTML, per document, so identical templates share one node. */
const TEMPLATE_CACHE = new WeakMap<Document, Map<string, Node>>();

/**
 * Parse a static HTML fragment once and return its root node so the compiler
 * can `cloneNode(true)` it per instantiation instead of issuing a chain of
 * `createElement` + `appendChild` calls.
 *
 * The HTML is parsed inside a `<template>` element, which has looser parser
 * rules than a generic host — notably, `<tr>` and `<td>` don't need to live
 * under an actual `<table>`, so we can template rows directly.
 *
 * The compiler emits one call per native JSX root, at module load:
 *   const _tmpl$0 = _template('<tr><td class="col-md-1"></td></tr>');
 *
 * `svg` is for a root that belongs in an `<svg>`. The parser only makes an SVG
 * element of it inside of one, and browsers do not draw any other.
 *
 * `dynamic` has the names of the attributes that are not in the HTML because
 * they are set later, by the position of their element (`*` for a spread).
 *
 * Per-instantiation:
 *   const el = _tmpl$0.cloneNode(true);
 */
export function _template(html: string, svg = false, dynamic?: Record<number, string>): Node {
  // The parser closes the `<svg>` itself. No compiled template looks like this,
  // so it does not share a cache entry with an HTML root such as `<a>`.
  if (svg) html = `<svg>${html}`;
  let cache = TEMPLATE_CACHE.get(document);
  if (!cache) {
    cache = new Map();
    TEMPLATE_CACHE.set(document, cache);
  }
  const key = dynamic ? html + Object.entries(dynamic) : html;
  const cached = cache.get(key);
  if (cached) return cached;

  const t = document.createElement('template');
  t.innerHTML = html;
  const raw = svg ? t.content.firstChild!.firstChild! : t.content.firstChild!;
  // Adopt/import the parsed prototype into `document` ONCE at template creation
  // time instead of calling `document.importNode(root, true)` on every single
  // clone. Subsequent clones run in the same document via native `cloneNode`.
  const doc = document;
  const root: Node = typeof doc.importNode === 'function'
    ? doc.importNode(raw, true)
    : raw;
  const fastClone = createSimpleTemplateClone(root);
  const origClone = root.cloneNode;
  const clone = (deep?: boolean): Node =>
    fastClone ? fastClone(deep !== false) : origClone.call(root, deep !== false);
  const template: Template = { root, dynamic: dynamic ?? {}, clone: () => clone(true) };
  // `cloneNode` is overridden so that during hydration it returns the
  // next unclaimed server node instead of a fresh clone.
  (root as unknown as { cloneNode: (deep?: boolean) => Node }).cloneNode = (deep?: boolean) =>
    isHydrating() ? hydration!.adoptTemplate(template) : clone(deep);
  cache.set(key, root);
  return root;
}

/**
 * Fast path for a simple HTML element (0 attributes, or a single `class`
 * attribute) that is empty or holds a single text node: build it with
 * `createElement` instead of `cloneNode`. Returns null for any other template.
 */
function createSimpleTemplateClone(root: Node): ((deep: boolean) => Node) | null {
  if (
    root.nodeType !== 1 ||
    (root as Element).namespaceURI !== 'http://www.w3.org/1999/xhtml'
  ) {
    return null;
  }

  const element = root as HTMLElement;
  const attrCount = element.attributes.length;
  let staticClass: string | null = null;
  if (attrCount === 1) {
    const attr = element.attributes[0]!;
    if (attr.name !== 'class') return null;
    staticClass = attr.value;
  } else if (attrCount > 1) {
    return null;
  }

  const tagName = element.localName;
  const first = element.firstChild;
  if (!first) {
    if (staticClass === null) {
      return () => document.createElement(tagName);
    }
    const cls = staticClass;
    return () => {
      const clone = document.createElement(tagName);
      clone.className = cls;
      return clone;
    };
  }
  if (first.nodeType === 3 && first.nextSibling === null) {
    const text = (first as Text).data;
    if (staticClass === null) {
      return (deep: boolean) => {
        const clone = document.createElement(tagName);
        if (deep) clone.textContent = text;
        return clone;
      };
    }
    const cls = staticClass;
    return (deep: boolean) => {
      const clone = document.createElement(tagName);
      clone.className = cls;
      if (deep) clone.textContent = text;
      return clone;
    };
  }
  return null;
}
