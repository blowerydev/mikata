/**
 * Compiled JSX templates: parse each unique static skeleton once and
 * clone it per instance (or adopt the server node during hydration).
 */

import { isHydrating, adoptNext, mayDiffer, setStaticChildren } from './adopt';
import { applyAttributes, leaveToSpread } from './dom';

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
export function _template(html: string, svg = false, dynamic: Record<number, string> = {}): Node {
  // The parser closes the `<svg>` itself. No compiled template looks like this,
  // so it does not share a cache entry with an HTML root such as `<a>`.
  if (svg) html = `<svg>${html}`;
  let cache = TEMPLATE_CACHE.get(document);
  if (!cache) {
    cache = new Map();
    TEMPLATE_CACHE.set(document, cache);
  }
  const key = html + Object.entries(dynamic);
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
  let skeleton: Skeleton | undefined;
  const isCopy = (node: Node): boolean => {
    differing.length = 0;
    return isCopyOf(skeleton ??= toSkeleton(root, dynamic), node);
  };
  const childCount = root.childNodes.length;
  const localTag = root.nodeType === 1 ? (root as Element).localName : undefined;
  // `cloneNode` is overridden below so that during hydration it returns the
  // next unclaimed server node instead of a fresh clone.
  (root as unknown as { cloneNode: (deep?: boolean) => Node }).cloneNode = (deep?: boolean) => {
    if (isHydrating()) {
      const adopted = adoptNext(localTag, isCopy);
      if (adopted && differing.length) matchAttributes(skeleton!);
      const node = adopted ?? clone(deep);
      if (childCount) setStaticChildren(node, childCount);
      return node;
    }
    return clone(deep);
  };
  cache.set(key, root);
  return root;
}

/**
 * What is fixed in an element of a template: its tag, attributes and children. A
 * child that is a string is text, and null is a slot. An only slot has no node in
 * the template.
 */
interface Skeleton {
  tag: string;
  children: (Skeleton | string | null)[];
  fixed: Attr[];
  /** The names of all attributes it may have, in lower case. */
  names: Set<string>;
  hasSpread: boolean;
}

/** `dynamic` is what `_template` got. `position` counts the elements. */
function toSkeleton(root: Node, dynamic: Record<number, string>): Skeleton {
  let position = 0;
  const visit = (element: Element): Skeleton => {
    // The user may have opened or closed a `<details>` already.
    const names = new Set(['open', ...(dynamic[position++]?.split(' ') ?? [])]);
    // The DOM of the server has no `attributes`.
    const fixed = [...(element.attributes ?? [])].filter(({ name }) => !names.has(name.toLowerCase()));
    for (const { name } of fixed) names.add(name.toLowerCase());
    const children: Skeleton['children'] = [];
    for (let child = element.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 1) children.push(visit(child as Element));
      else children.push(child.nodeType === 3 ? (child as Text).data : null);
    }
    return { tag: element.localName, children, fixed, names, hasSpread: names.has('*') };
  };
  return visit(root as Element);
}

/** Elements that `isCopyOf` found to have other attributes than their template. */
const differing: { element: Element; skeleton: Skeleton }[] = [];

function hasOtherAttributes(element: Element, { fixed, names }: Skeleton): boolean {
  // This runs for all of the page, and `attributes` is slow.
  if (!element.hasAttributes?.()) return fixed.length > 0;
  for (let i = 0; i < fixed.length; i++) {
    if (element.getAttribute(fixed[i]!.name) !== fixed[i]!.value) return true;
  }
  const all = element.getAttributeNames();
  if (all.length === fixed.length) return false;
  for (let i = 0; i < all.length; i++) {
    if (!names.has(all[i]!) && !names.has(all[i]!.toLowerCase())) return true;
  }
  return false;
}

/** Whether `element` has this attribute. A script may have added classes to those of the template. */
function keepsAttribute(element: Element, { name, value }: Attr): boolean {
  const current = element.getAttribute(name);
  if (current === value || name !== 'class' || !current) return current === value;
  const classes = new Set(current.split(/\s+/));
  return value.split(/\s+/).every((part) => !part || classes.has(part));
}

const hasFixed = ({ fixed, children }: Skeleton): boolean =>
  fixed.length > 0 || children.some((child) => child !== null && typeof child === 'object' && hasFixed(child));

/**
 * Give the adopted elements in `differing` the attributes of their template. What
 * sets the others runs after this, as it does for a new element.
 *
 * Attributes that are not in the template stay if the fixed ones show that the
 * server used the same one: a script or a browser extension added them before
 * hydration. Otherwise they come from another branch. A spread may set any, so it
 * removes those itself that it leaves out.
 */
function matchAttributes(root: Skeleton): void {
  const isOther = differing.some(({ element, skeleton }) =>
    skeleton.fixed.some((attribute) => !keepsAttribute(element, attribute)));
  const isUnsure = !isOther && mayDiffer() && !hasFixed(root);
  for (const { element, skeleton: { fixed, names, hasSpread } } of differing) {
    const changes = new Map<string, Attr | null>();
    for (const { name } of isOther || isUnsure || hasSpread ? element.attributes : []) {
      // The runtime takes its own marks off when it has read them.
      if (names.has(name.toLowerCase()) || name.startsWith('data-mkt-')) continue;
      if (isUnsure && !hasSpread && name.startsWith('data-')) continue;
      changes.set(name, null);
    }
    for (const attribute of isOther ? fixed : []) {
      if (element.getAttribute(attribute.name) !== attribute.value) changes.set(attribute.name, attribute);
    }
    if (hasSpread) leaveToSpread(element, changes);
    else applyAttributes(element, changes);
  }
}

/**
 * Whether the server may have rendered `node` from this template. Attributes do
 * not count, but elements with others are noted in `differing`.
 */
function isCopyOf(skeleton: Skeleton, node: Node): boolean {
  const { tag, children } = skeleton;
  if ((node as Element).localName !== tag) return false;
  if (hasOtherAttributes(node as Element, skeleton)) differing.push({ element: node as Element, skeleton });
  const count = children.length;
  if (count === 0) return true;
  let copy = node.firstChild;
  // The compiler puts a space where the text of a signal goes.
  if (count === 1 && children[0] === ' ') {
    return !copy || (copy.nodeType === 3 && !copy.nextSibling);
  }
  for (let i = 0; i < count; i++) {
    const child = children[i]!;
    // The last slot may have any number of nodes, and others have one.
    if (child === null && i === count - 1) return true;
    if (!copy) return false;
    // This runs for all of the page, so it reads as little as it can: only text
    // and comments have `data`, and only elements a `localName`.
    if (typeof child === 'string' ? (copy as Text).data !== child : child && !isCopyOf(child, copy)) {
      return false;
    }
    copy = copy.nextSibling;
  }
  return !copy;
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
