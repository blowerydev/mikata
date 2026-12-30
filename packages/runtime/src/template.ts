/**
 * Compiled JSX templates: parse each unique static skeleton once and
 * clone it per instance (or adopt the server node during hydration).
 */

import { isHydrating, adoptNext } from './adopt';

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
 * Per-instantiation:
 *   const el = _tmpl$0.cloneNode(true);
 */
export function _template(html: string): Node {
  let cache = TEMPLATE_CACHE.get(document);
  if (!cache) {
    cache = new Map();
    TEMPLATE_CACHE.set(document, cache);
  }
  const cached = cache.get(html);
  if (cached) return cached;

  const t = document.createElement('template');
  t.innerHTML = html;
  const raw = t.content.firstChild!;
  // Adopt/import the parsed prototype into `document` ONCE at template creation
  // time instead of calling `document.importNode(root, true)` on every single
  // clone. Subsequent clones run in the same document via native `cloneNode`.
  const doc = document;
  const root: Node = typeof doc.importNode === 'function'
    ? doc.importNode(raw, true)
    : raw;
  const fastClone = createSimpleTemplateClone(root);
  const origClone = root.cloneNode;
  const localTag = root.nodeType === 1 ? (root as Element).localName : undefined;
  // `cloneNode` is overridden below so that during hydration it returns the
  // next unclaimed server node instead of a fresh clone.
  (root as unknown as { cloneNode: (deep?: boolean) => Node }).cloneNode = (deep?: boolean) => {
    if (isHydrating()) {
      const adopted = adoptNext(localTag);
      if (adopted) return adopted;
    }
    if (fastClone) return fastClone(deep !== false);
    return origClone.call(root, deep !== false);
  };
  cache.set(html, root);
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
