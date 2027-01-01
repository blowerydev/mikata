/**
 * HTML serialization for server-rendered nodes + safe JSON state embedding.
 */

import {
  ELEMENT_NODE,
  TEXT_NODE,
  COMMENT_NODE,
  DOCUMENT_FRAGMENT_NODE,
  HTML_NODE,
  type SHtml,
  isRawTextElement,
  isValidAttributeName,
  VOID_ELEMENTS,
  unescapeEntities,
  type SNode,
  type SElement,
  type SText,
  type SComment,
} from './dom-shim';

/** How many `ErrorBoundary` components or branches `node` is the only content of. */
function countOwners(node: SNode, kind: 'boundary' | 'branch'): number {
  let count = 0;
  if (node._owners) for (const owner of node._owners) if (owner.kind === kind && !owner.ended) count++;
  return count;
}

/** Elements whose content is plain text for the HTML parser, with entities. */
const TEXT_ONLY_ELEMENTS = new Set(['title', 'textarea']);

/**
 * Parents that the HTML parser moves a `<mkt-slot>` out of, that drop it, or that
 * ignore what is in it (see `hidesSlots` in the runtime).
 */
const NO_SLOT_PARENTS = new Set([
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup', 'select', 'optgroup', 'option',
  'picture', 'audio', 'video', 'object', 'details', 'fieldset', 'head',
]);

/**
 * Whether the `<mkt-slot>` that `node` is, or gets, has to be written as
 * comments: because hydration takes it off again, or because of where it is. SVG
 * would not draw what is in the element.
 */
function needsComments(node: SNode): boolean {
  if (node._role === 'position') return true;
  let parent = node.parentNode as SElement | null;
  while (parent && (parent._lowerTag === 'mkt-slot' || parent._role === 'streamed')) parent = parent.parentNode as SElement | null;
  if (parent && NO_SLOT_PARENTS.has(parent._lowerTag)) return true;
  return isInSvg(node);
}

export function isInSvg(node: SNode): boolean {
  for (let parent = node.parentNode as SElement | null; parent; parent = parent.parentNode as SElement | null) {
    if (parent._lowerTag === 'svg') return true;
    if (parent._lowerTag === 'foreignobject') return false;
  }
  return false;
}

/** Whether the HTML parser would not leave `node`, a `<div>` of the runtime, where it is. */
function movesDiv(node: SNode): boolean {
  for (let parent = node.parentNode as SElement | null; parent; parent = parent.parentNode as SElement | null) {
    if (parent._lowerTag === 'p') return true;
  }
  return needsComments(node);
}

/**
 * `tag` is the start of a `<mkt-slot>`, up to its `>`. Comments stay where they
 * are. Hydration makes a slot of them again (see `restoreSlots` in the runtime's
 * `adopt.ts`).
 */
function wrapInSlot(node: SNode, tag: string, content: string): string {
  return needsComments(node) ? asComments(tag, content) : `${tag}>${content}</mkt-slot>`;
}

const asComments = (tag: string, content: string): string =>
  `<!--${tag.slice(1).replace(/>/g, '&gt;')}-->${content}<!--/mkt-slot-->`;

/**
 * Stringify an S-DOM subtree to HTML, escaping text and attributes. The root of
 * an `ErrorBoundary` or a branch gets a mark where hydration needs one to find
 * it (see `BOUNDARY_ATTRIBUTE` and `BRANCH_ATTRIBUTE` in the runtime's `adopt.ts`).
 */
export function serializeNode(node: SNode): string {
  if (node.nodeType === TEXT_NODE) {
    const text = escapeText((node as SText).data);
    const boundaries = countOwners(node, 'boundary');
    if (!boundaries || !text) return text;
    return wrapInSlot(node, `<mkt-slot style="display:contents" data-mkt-boundary="${boundaries}"`, text);
  }
  if (node.nodeType === COMMENT_NODE) {
    const data = (node as SComment).data;
    // Compiler-emitted template markers (`<!>`, parsed as empty comments)
    // do not survive serialization. Keeping them would inflate SSR child
    // counts: templates have [static, <!>, static], but after rendering
    // the tree is [static, content, <!>, static]. The client's compiled
    // navigation walks `.firstChild.nextSibling` by template index, so
    // the extra comment desynchronises every lookup. Dropping the marker
    // leaves [static, content, static], which matches the template
    // structurally (single-root dynamic content replaces the marker).
    // Named comments are kept: `<!--each-->` is runtime-created, and the
    // runtime names a marker `<!--slot-->` when its slot rendered nothing.
    if (data === '') return '';
    const boundaries = countOwners(node, 'boundary');
    return `<!--${boundaries ? `mkt-boundary:${boundaries} ` : ''}${escapeComment(data)}-->`;
  }
  if (node.nodeType === DOCUMENT_FRAGMENT_NODE) {
    let out = '';
    for (const c of node.childNodes) out += serializeNode(c);
    return out;
  }
  if (node.nodeType === ELEMENT_NODE) {
    return serializeElement(node as SElement);
  }
  if (node.nodeType === HTML_NODE) return (node as SHtml).t;
  return '';
}

function isEventAttrName(k: string): boolean {
  if (k.length < 3 || k.charCodeAt(0) !== 111 || k.charCodeAt(1) !== 110) return false;
  const c2 = k.charCodeAt(2);
  // Matches `on[A-Z]...`
  if (c2 >= 65 && c2 <= 90) return true;
  // Matches `on[a-z]+`
  if (c2 < 97 || c2 > 122) return false;
  for (let i = 3; i < k.length; i++) {
    const c = k.charCodeAt(i);
    if (c < 97 || c > 122) return false;
  }
  return true;
}

function serializeElement(el: SElement): string {
  const tag = el._lowerTag;
  let out = `<${tag}`;

  const { className } = el;
  if (className) {
    out += ` class="${escapeAttr(className)}"`;
  }
  const cssText = el._getCssText();
  if (cssText) {
    out += ` style="${escapeAttr(cssText)}"`;
  }
  const attrs = el._getAttrsMap();
  if (attrs && attrs.size > 0) {
    for (const [k, v] of attrs) {
      // Drop any `on*` attributes that snuck in — server never emits handlers.
      if (isEventAttrName(k)) continue;
      // Names are written unescaped; never emit one that could break out.
      if (!isValidAttributeName(k)) continue;
      if (k === 'value' && tag === 'textarea') continue;
      out += v === '' ? ` ${k}` : ` ${k}="${escapeAttr(String(v))}"`;
    }
  }
  if (el._owners && (tag === 'mkt-slot' || tag === 'svg')) {
    const boundaries = countOwners(el, 'boundary');
    if (boundaries) out += ` data-mkt-boundary="${boundaries}"`;
  }
  if (tag === 'mkt-slot') {
    let content = '';
    for (const child of el.childNodes) content += serializeNode(child);
    const branches = /^<(?:!--)?mkt-slot/.test(content) ? countOwners(el, 'branch') : 0;
    if (branches) out += ` data-mkt-branch="${branches}"`;
    return wrapInSlot(el, out, content);
  }
  if (VOID_ELEMENTS.has(tag)) return `${out}>`;
  if (tag === 'script' || tag === 'style') {
    return `${out}>${escapeRawText(tag, el.textContent)}</${tag}>`;
  }

  if (tag === 'textarea') {
    const value = el.getAttribute('value');
    return `${out}>${textareaText(value === null ? serializeTextOnly(el) : escapeText(value))}</textarea>`;
  }
  if (TEXT_ONLY_ELEMENTS.has(tag)) return `${out}>${serializeTextOnly(el)}</${tag}>`;

  let content = '';
  const kids = el.childNodes;
  let hasComments = false;
  for (let i = 0; i < kids.length; i++) {
    const kid = kids[i]!;
    content += serializeNode(kid);
    if ((kid as SElement)._lowerTag === 'mkt-slot' || (kid._owners && kid.nodeType === TEXT_NODE)) {
      hasComments ||= needsComments(kid);
    } else if (kid._role === 'wrapper') {
      hasComments ||= movesDiv(kid);
    }
  }
  if (el._role !== null && movesDiv(el)) {
    if (el._role === 'wrapper') return asComments(out.replace('<div', '<mkt-slot div'), content);
    // The only elements that a table may have in between rows.
    const id = escapeAttr(el.getAttribute('id')!);
    return `<template id="${id}"></template>${content}<template id="${id}_end"></template>`;
  }
  if (tag === 'select' && el._selected != null) content = markSelected(content, el._selected);
  // Lets hydration find the comments without a search through the page.
  if (hasComments) out += ' data-mkt-slots';
  return `${out}>${content}</${tag}>`;
}

/**
 * Mark the options with `value` in the HTML of a `<select>`, which has no `value`
 * attribute: the first one, or for an array all of them. Without such an option,
 * nothing changes.
 */
export function markSelected(html: string, value: unknown): string {
  const isMany = Array.isArray(value);
  const values: string[] = isMany ? value.map(String) : [String(value)];
  let isFound = false;
  const marked = html.replace(OPTION, (match, attributes: string | undefined, content: string) => {
    if (attributes === undefined) return match;
    const all = [...attributes.matchAll(ATTRIBUTE)];
    const own = all.find(([, name]) => name === 'value');
    const optionValue = unescapeEntities(own ? own[2] ?? '' : content.replace(MARKUP, ''));
    const isSelected = (isMany || !isFound) && values.includes(own ? optionValue : collapseSpaces(optionValue));
    isFound ||= isSelected;
    const others = all.filter(([, name]) => name !== 'selected').map(([text]) => text).join('');
    return `<option${others}${isSelected ? ' selected' : ''}>${content}</option>`;
  });
  return isFound ? marked : html;
}

const OPTION = /<!--[^]*?-->|<option(?=[\s>])((?:"[^"]*"|[^">])*)>([^]*?)<\/option>/g;
const ATTRIBUTE = /\s([^\s"=]+)(?:="([^"]*)")?/g;
const MARKUP = /<!--[^]*?-->|<[^>]*>/g;
const collapseSpaces = (text: string): string => text.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');

/**
 * `text` as the content of a `<textarea>`, which is where HTML has its value: it
 * has no `value` attribute. The HTML parser drops a line break at the start.
 */
export function textareaText(text: string): string {
  return /^[\r\n]/.test(text) ? `\n${text}` : text;
}

/** The content of a `<title>` or `<textarea>`, without the slots and comments that would show as text. */
function serializeTextOnly(el: SElement): string {
  let out = '';
  for (const child of el.childNodes) {
    if (child.nodeType === TEXT_NODE) out += escapeText((child as SText).data);
    else if ((child as SElement)._lowerTag === 'mkt-slot') out += serializeTextOnly(child as SElement);
    else if (child.nodeType !== COMMENT_NODE) out += serializeNode(child);
  }
  return out;
}

/**
 * Text of a `<script>` or `<style>`. Entities aren't decoded there, so only
 * the sequences that would end the element early (or, with `<!--` in a
 * script, keep it from ending) get a backslash, which both languages ignore
 * inside strings.
 */
function escapeRawText(tag: string, text: string): string {
  const safe = text.replace(new RegExp(`<(?=/${tag})`, 'gi'), '<\\');
  return tag === 'script' ? safe.replace(/<!--/g, '<\\!--') : safe;
}

/**
 * Escape HTML text content. `<`, `>`, `&` is enough for text — quotes
 * don't need escaping outside attribute values.
 */
export function escapeText(s: unknown): string {
  const value = String(s ?? '');
  if (
    value.indexOf('<') < 0 &&
    value.indexOf('>') < 0 &&
    value.indexOf('&') < 0
  ) {
    return value;
  }

  let out = '';
  let left = 0;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    let escaped = '';
    if (code === 60) escaped = '&lt;';
    else if (code === 62) escaped = '&gt;';
    else if (code === 38) escaped = '&amp;';
    if (escaped) {
      if (left < i) out += value.slice(left, i);
      out += escaped;
      left = i + 1;
    }
  }
  return left < value.length ? out + value.slice(left) : out;
}

/** Escape an attribute value. `"` is the delimiter, so it must go. */
export function escapeAttr(s: string): string {
  if (
    s.indexOf('&') < 0 &&
    s.indexOf('"') < 0 &&
    s.indexOf('<') < 0
  ) {
    return s;
  }

  let out = '';
  let left = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    let escaped = '';
    if (code === 38) escaped = '&amp;';
    else if (code === 34) escaped = '&quot;';
    else if (code === 60) escaped = '&lt;';
    if (escaped) {
      if (left < i) out += s.slice(left, i);
      out += escaped;
      left = i + 1;
    }
  }
  return left < s.length ? out + s.slice(left) : out;
}

/**
 * Serialise a JSON-stringifiable value for embedding inside a `<script>` tag.
 *
 * Escapes characters that could break out of the script context:
 *   - `<` → `\u003c` (breaks `</script>`, `<!--`, `<script` sequences)
 *   - `>` → `\u003e` (defence in depth)
 *   - `&` → `\u0026` (defence in depth)
 *   - U+2028 / U+2029 — valid JSON but invalid JS string literals; some
 *     older parsers choke.
 *
 * Replacing `<` with `\u003c` keeps the JSON valid and prevents any
 * attacker-controlled string from closing the script element.
 */
export function escapeStateScript(jsonText: string): string {
  return jsonText.replace(/[<>&\u2028\u2029]/g, (c) => STATE_ESCAPES[c]!);
}

const STATE_ESCAPES: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/**
 * Build the `<script>` tag that primes `window.__MIKATA_STATE__` for the
 * client. `state` must be a plain JSON-stringifiable value.
 */
export function renderStateScript(
  state: unknown,
  globalName = '__MIKATA_STATE__',
): string {
  const json = JSON.stringify(state ?? {});
  const safe = escapeStateScript(json);
  // Bracket access with a quoted name, so a `globalName` that isn't a valid
  // identifier can't be read as code.
  return `<script>window[${JSON.stringify(globalName)}]=${safe}</script>`;
}

export function escapeComment(data: string): string {
  return data.replace(/--/g, '- -').replace(/-$/g, '- ');
}
