/**
 * Compiled JSX templates: parse each unique static skeleton once and
 * clone it per instance (or adopt the server node during hydration).
 */

import { isHydrating, adoptNext } from './adopt';

/**
 * Parse a static HTML fragment once and return its root node so the compiler
 * can `cloneNode(true)` it per instantiation instead of issuing a chain of
 * `createElement` + `appendChild` calls.
 *
 * The HTML is parsed inside a `<template>` element, which has looser parser
 * rules than a generic host — notably, `<tr>` and `<td>` don't need to live
 * under an actual `<table>`, so we can template rows directly.
 *
 * The compiler calls this once per unique JSX skeleton at module load:
 *   const _tmpl$0 = _template('<tr><td class="col-md-1"></td></tr>');
 *
 * Per-instantiation:
 *   const el = _tmpl$0.cloneNode(true);  // ~3x cheaper than rebuilding
 */
const TEMPLATE_CACHE = new WeakMap<Document, Map<string, Node>>();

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
  const root = t.content.firstChild!;
  const fastClone = createSimpleTemplateClone(root);
  // Swap the per-instance `cloneNode` so that during hydration it pops the
  // next unclaimed node from the adoption cursor instead of creating a
  // fresh deep clone. Non-hydrating callers go through the native path and
  // pay nothing for the check.
  // `root` lives in the template's inert content document, so a plain
  // clone would have to be adopted into the page's document on every
  // insert. `importNode` creates the copy in the right document directly.
  // The SSR DOM shim has no inert document or `importNode`; clone there.
  const doc = document;
  const nativeClone: (deep?: boolean) => Node = typeof doc.importNode === 'function'
    ? (deep) => doc.importNode(root, deep !== false)
    : root.cloneNode.bind(root);
  (root as unknown as { cloneNode: (deep?: boolean) => Node }).cloneNode = (deep?: boolean) => {
    if (isHydrating()) {
      const adopted = adoptNext();
      if (adopted) return adopted;
    }
    if (fastClone) return fastClone(deep !== false);
    return nativeClone(deep);
  };
  cache.set(html, root);
  return root;
}

function createSimpleTemplateClone(root: Node): ((deep: boolean) => Node) | null {
  if (
    root.nodeType !== 1 ||
    (root as Element).namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
    (root as Element).attributes.length !== 0
  ) {
    return null;
  }

  const element = root as HTMLElement;
  const tagName = element.localName;
  const first = element.firstChild;
  if (!first) {
    return () => document.createElement(tagName);
  }
  if (first.nodeType === 3 && first.nextSibling === null) {
    const text = (first as Text).data;
    return (deep: boolean) => {
      const clone = document.createElement(tagName);
      if (deep) clone.textContent = text;
      return clone;
    };
  }
  return null;
}
