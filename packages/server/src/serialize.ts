/**
 * HTML serialization for server-rendered nodes + safe JSON state embedding.
 */

import {
  ELEMENT_NODE,
  TEXT_NODE,
  COMMENT_NODE,
  DOCUMENT_FRAGMENT_NODE,
  isRawTextElement,
  isValidAttributeName,
  VOID_ELEMENTS,
  type SNode,
  type SElement,
  type SText,
  type SComment,
} from './dom-shim';

/** Stringify an S-DOM subtree to HTML, escaping text and attributes. */
export function serializeNode(node: SNode): string {
  if (node.nodeType === TEXT_NODE) {
    return escapeText((node as SText).data);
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
    return `<!--${escapeComment(data)}-->`;
  }
  if (node.nodeType === DOCUMENT_FRAGMENT_NODE) {
    let out = '';
    for (const c of node.childNodes) out += serializeNode(c);
    return out;
  }
  if (node.nodeType === ELEMENT_NODE) {
    return serializeElement(node as SElement);
  }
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

  if (el.className) {
    out += ` class="${escapeAttr(el.className)}"`;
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
      out += v === '' ? ` ${k}` : ` ${k}="${escapeAttr(String(v))}"`;
    }
  }
  out += '>';

  if (VOID_ELEMENTS.has(tag)) return out;

  if (tag === 'script' || tag === 'style') out += escapeRawText(tag, el.textContent);
  else {
    const kids = el.childNodes;
    for (let i = 0; i < kids.length; i++) out += serializeNode(kids[i]!);
  }
  out += `</${tag}>`;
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
