/**
 * Minimal server-side DOM implementation.
 *
 * Shimmed onto `globalThis.document` during `renderToString()` so the
 * existing `@mikata/runtime` DOM helpers (which call `document.*` and
 * operate on Node-shaped objects) work unchanged server-side.
 *
 * The shim only implements what Mikata's runtime + compiler output
 * actually touch — not a full HTML5 DOM.
 */

import { escapeAttr, escapeComment, escapeText } from './serialize';

export const ELEMENT_NODE = 1;
export const TEXT_NODE = 3;
export const COMMENT_NODE = 8;
export const DOCUMENT_FRAGMENT_NODE = 11;
/** Of `SHtml`. Browsers use it for a CDATA section, which no page has. */
export const HTML_NODE = 4;

type NodeType =
  | typeof ELEMENT_NODE
  | typeof TEXT_NODE
  | typeof COMMENT_NODE
  | typeof DOCUMENT_FRAGMENT_NODE
  | typeof HTML_NODE;

const EMPTY_CHILD_NODES: SNode[] = [];
const EMPTY_ATTRS: ReadonlyArray<[string, string]> = [];

export abstract class SNode {
  abstract nodeType: NodeType;
  parentNode: SNode | null = null;
  childNodes: SNode[] = EMPTY_CHILD_NODES;
  /**
   * Last known position in `parentNode.childNodes`. Only a hint: it is
   * verified before use and refreshed on a miss, so sibling walks (the
   * compiler's `.firstChild.nextSibling...` navigation) are O(1) per step
   * instead of an `indexOf` scan.
   */
  _idx = -1;
  /**
   * The `ErrorBoundary` children and control-flow branches this node is the root
   * of. Set by the runtime's `markRoot`; `serializeNode` writes marks for
   * hydration from it.
   */
  _owners: readonly { kind: 'boundary' | 'branch'; ended: boolean }[] | null = null;

  /**
   * What an element is for, if the app did not ask for it:
   * - `position`: a `<mkt-slot>` that only keeps the place of a dynamic slot.
   *   Set by the runtime.
   * - `wrapper`: see the runtime's `markWrapper`.
   * - `streamed`: a streamed `Suspense` takes its place.
   */
  _role: 'position' | 'wrapper' | 'streamed' | null = null;

  /** Make this node the root of everything that `node` was the root of. */
  _takeOwners(node: SNode): void {
    if (node._owners) this._owners = [...(this._owners ?? []), ...node._owners];
  }

  protected _ensureChildNodes(): SNode[] {
    if (this.childNodes === EMPTY_CHILD_NODES) {
      this.childNodes = [];
    }
    return this.childNodes;
  }

  get firstChild(): SNode | null {
    const first = this.childNodes[0];
    if (!first) return null;
    first._idx = 0;
    return first;
  }

  get lastChild(): SNode | null {
    const i = this.childNodes.length - 1;
    const last = this.childNodes[i];
    if (!last) return null;
    last._idx = i;
    return last;
  }

  get nextSibling(): SNode | null {
    const parent = this.parentNode;
    if (!parent) return null;
    const i = this._indexIn(parent);
    const next = parent.childNodes[i + 1];
    if (!next) return null;
    next._idx = i + 1;
    return next;
  }

  get previousSibling(): SNode | null {
    const parent = this.parentNode;
    if (!parent) return null;
    const i = this._indexIn(parent);
    if (i <= 0) return null;
    const prev = parent.childNodes[i - 1]!;
    prev._idx = i - 1;
    return prev;
  }

  /** Index of this node in `parent.childNodes`, using the cached hint. */
  _indexIn(parent: SNode): number {
    const kids = parent.childNodes;
    const hint = this._idx;
    if (hint >= 0 && hint < kids.length && kids[hint] === this) return hint;
    const i = kids.indexOf(this);
    this._idx = i;
    return i;
  }

  appendChild<T extends SNode>(child: T): T {
    if (child.nodeType === DOCUMENT_FRAGMENT_NODE) {
      const frag = child as unknown as SDocumentFragment;
      const kids = frag.childNodes;
      if (kids.length === 0) return child;
      const targetKids = this._ensureChildNodes();
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i]!;
        if (k.parentNode && k.parentNode !== frag) k.parentNode.removeChild(k);
        k.parentNode = this;
        k._idx = targetKids.length;
        targetKids.push(k);
      }
      frag.childNodes = EMPTY_CHILD_NODES;
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    const targetKids = this._ensureChildNodes();
    child.parentNode = this;
    child._idx = targetKids.length;
    targetKids.push(child);
    return child;
  }

  insertBefore<T extends SNode>(child: T, ref: SNode | null): T {
    if (!ref) return this.appendChild(child);
    if (child.nodeType !== DOCUMENT_FRAGMENT_NODE && child.parentNode) {
      // Detach first so the ref index below is computed on the final list.
      child.parentNode.removeChild(child);
    }
    const idx = ref.parentNode === this ? ref._indexIn(this) : -1;
    if (idx < 0) return this.appendChild(child);
    const targetKids = this._ensureChildNodes();
    if (child.nodeType === DOCUMENT_FRAGMENT_NODE) {
      const frag = child as unknown as SDocumentFragment;
      const kids = frag.childNodes;
      if (kids.length === 0) return child;
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i]!;
        if (k.parentNode && k.parentNode !== frag) k.parentNode.removeChild(k);
        k.parentNode = this;
      }
      targetKids.splice(idx, 0, ...kids);
      frag.childNodes = EMPTY_CHILD_NODES;
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    targetKids.splice(idx, 0, child);
    return child;
  }

  removeChild<T extends SNode>(child: T): T {
    const i = child.parentNode === this ? child._indexIn(this) : -1;
    if (i >= 0) {
      this.childNodes.splice(i, 1);
      child.parentNode = null;
    }
    return child;
  }

  replaceChild(newChild: SNode, oldChild: SNode): SNode {
    if (oldChild.parentNode !== this) return oldChild;
    if (newChild.parentNode) newChild.parentNode.removeChild(newChild);
    const i = oldChild._indexIn(this);
    if (i < 0) return oldChild;
    this.childNodes[i] = newChild;
    newChild._takeOwners(oldChild);
    newChild._idx = i;
    newChild.parentNode = this;
    oldChild.parentNode = null;
    return oldChild;
  }

  /**
   * Standard DOM: detach every existing child, then insert the given
   * nodes (and/or strings) in order. Common in imperative components
   * that rebuild a slot each render - calling it with no args is an
   * idiomatic "clear children".
   */
  replaceChildren(...nodes: Array<SNode | string>): void {
    const kids = this.childNodes;
    for (let i = 0; i < kids.length; i++) {
      kids[i]!.parentNode = null;
    }
    this.childNodes = EMPTY_CHILD_NODES;
    for (const entry of nodes) {
      const node =
        typeof entry === 'string' ? (new SText(entry) as unknown as SNode) : entry;
      this.appendChild(node);
    }
  }

  abstract cloneNode(deep?: boolean): SNode;

  // No-op listener API — server never dispatches events.
  addEventListener(): void {}
  removeEventListener(): void {}
  dispatchEvent(): boolean {
    return false;
  }
}

export class SText extends SNode {
  nodeType = TEXT_NODE as typeof TEXT_NODE;
  /** Written directly by compiled text bindings. */
  data: string;

  constructor(data: string) {
    super();
    this.data = data;
  }

  get textContent(): string {
    return this.data;
  }

  set textContent(v: string) {
    this.data = v;
  }

  /** Cut the text at `offset`; the rest becomes the next sibling. */
  splitText(offset: number): SText {
    const rest = new SText(this.data.slice(offset));
    this.data = this.data.slice(0, offset);
    this.parentNode?.insertBefore(rest, this.nextSibling);
    return rest;
  }

  cloneNode(): SText {
    return new SText(this.data);
  }
}

/**
 * HTML of compiled JSX with `generate: 'ssr'`. As a node it can go wherever the
 * runtime puts elements, such as in a row of `each()` or the children of a component.
 */
export class SHtml extends SNode {
  nodeType = HTML_NODE as typeof HTML_NODE;
  readonly t: string;

  constructor(t: string) {
    super();
    this.t = t;
  }

  cloneNode(): SHtml {
    return new SHtml(this.t);
  }

  toString(): string {
    return this.t;
  }
}

export class SComment extends SNode {
  nodeType = COMMENT_NODE as typeof COMMENT_NODE;
  data: string;

  constructor(data: string) {
    super();
    this.data = data;
  }

  cloneNode(): SComment {
    return new SComment(this.data);
  }
}

/**
 * Whether `value` can only be the value of one property. Browsers reject others
 * in `style.setProperty()`; written to HTML, they could add declarations.
 */
export function isSafeStyleValue(value: string): boolean {
  if (!/[;"'()\\\n{}[\]]|\/\*/.test(value)) return true;
  const closers: string[] = [];
  let quote = '';
  for (let i = 0; i < value.length; i++) {
    const c = value[i]!;
    if (c === '\\') {
      // An escape at the end would take the `;` that is written after the value.
      if (++i >= value.length) return false;
    } else if (quote) {
      if (c === '\n') return false;
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '/' && value[i + 1] === '*' && !isUnquotedUrl(value, closers.length, i)) {
      i = value.indexOf('*/', i + 2) + 1;
      if (i === 0) return false;
    } else if (c === '(' || c === '[' || c === '{') {
      closers.push(c === '(' ? ')' : c === '[' ? ']' : '}');
    } else if (c === ')' || c === ']' || c === '}') {
      if (closers.pop() !== c) return false;
    } else if (c === ';' && closers.length === 0) {
      return false;
    }
  }
  return !quote && closers.length === 0;
}

/** Whether position `i` in `value` is in a `url(...)` without quotes, where `/*` is no comment. */
function isUnquotedUrl(value: string, depth: number, i: number): boolean {
  return depth > 0 && /\burl\([^"'()]*$/i.test(value.slice(0, i));
}

class SStyle {
  private _text = '';
  private _props: Map<string, string> | null = null;

  get cssText(): string {
    if (this._text) return this._text;
    const props = this._props;
    if (!props || props.size === 0) return '';
    let out = '';
    for (const [k, v] of props) {
      out += out ? ` ${k}: ${v};` : `${k}: ${v};`;
    }
    return out;
  }

  set cssText(v: string) {
    this._text = v;
    if (this._props) this._props.clear();
  }

  /** Split assigned `cssText` into properties, so one can be changed. */
  private _parseText(): void {
    if (!this._text) return;
    // A `;` inside quotes or parentheses is part of the value.
    const declarations = this._text.match(/(?:"[^"]*"|'[^']*'|\([^)]*\)|[^;"'(])+/g) ?? [];
    this._text = '';
    for (const declaration of declarations) {
      const colon = declaration.indexOf(':');
      if (colon < 0) continue;
      this.setProperty(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
    }
  }

  getPropertyValue(prop: string): string {
    if (this._text) this._parseText();
    return this._props?.get(prop) ?? '';
  }

  setProperty(prop: string, value: string | null): void {
    if (value === '' || value === null) {
      this.removeProperty(prop);
      return;
    }
    if (this._text) this._parseText();
    if (!isSafeStyleValue(String(value)) || /[;:{}\s]/.test(prop)) return;
    (this._props ??= new Map()).set(prop, value);
  }

  removeProperty(prop: string): string {
    if (this._text) this._parseText();
    const props = this._props;
    if (!props) return '';
    const v = props.get(prop);
    if (v !== undefined) {
      props.delete(prop);
      return v;
    }
    return '';
  }

  _clone(): SStyle {
    const copy = new SStyle();
    copy._text = this._text;
    if (this._props && this._props.size > 0) {
      copy._props = new Map(this._props);
    }
    return copy;
  }
}

/** CSS name of a style property (`zIndex`), or null if `name` can't be one. */
function stylePropertyName(name: string | symbol): string | null {
  // Browsers only take custom properties through `setProperty`.
  if (typeof name !== 'string' || name.startsWith('--') || name in Object.prototype) return null;
  if (name === 'cssFloat') return 'float';
  const cssName = camelToKebab(name);
  return cssName.startsWith('webkit-') ? `-${cssName}` : cssName;
}

// `style.display = 'none'` and `style.display`. The proxy is behind the
// prototype, so it only sees names that `SStyle` doesn't define: `cssText`
// and `setProperty` never go through it.
Object.setPrototypeOf(SStyle.prototype, new Proxy(Object.prototype, {
  get(target, name, style: SStyle) {
    const cssName = stylePropertyName(name);
    return cssName === null ? Reflect.get(target, name, style) : style.getPropertyValue(cssName);
  },
  set(target, name, value, style: SStyle) {
    const cssName = stylePropertyName(name);
    if (cssName === null) return Reflect.set(target, name, value, style);
    // Browsers ignore `undefined`: it isn't a valid value.
    if (value !== undefined) style.setProperty(cssName, value === null ? null : String(value));
    return true;
  },
}));

const INVALID_ATTRIBUTE_NAME = /[\s"'<>\/=\u0000]/;

export function isValidAttributeName(name: string): boolean {
  return name.length > 0 && !INVALID_ATTRIBUTE_NAME.test(name);
}

function invalidCharacterError(message: string): Error {
  return typeof DOMException === 'function'
    ? new DOMException(message, 'InvalidCharacterError')
    : Object.assign(new Error(message), { name: 'InvalidCharacterError' });
}

/**
 * The name that `setAttribute` and the like use. Browsers make it lower case for
 * HTML elements. In an SVG the case counts (`viewBox`), and an element here does
 * not know whether it is in one, so this is only for those that are stored apart.
 */
function storedName(name: string): string {
  if (name.length !== 5) return name;
  const lower = name.toLowerCase();
  return lower === 'style' || lower === 'class' ? lower : name;
}

export class SElement extends SNode {
  nodeType = ELEMENT_NODE as typeof ELEMENT_NODE;
  tagName: string; // uppercase, matches DOM
  /** Cached lowercase tag name for fast serialization and cloning. */
  _lowerTag: string;
  private _attrs: Map<string, string> | null = null;
  private _style: SStyle | null = null;
  // Kept apart from `_attrs`; the serializer emits it as `class`.
  private _className: string | null = null;
  /** The value of a `<select>`. HTML has it on the options. Only there if it was set. */
  declare _selected?: unknown;

  constructor(tag: string, lowerTag?: string) {
    super();
    if (lowerTag !== undefined) {
      this.tagName = tag;
      this._lowerTag = lowerTag;
    } else {
      this.tagName = tag.toUpperCase();
      this._lowerTag = tag.toLowerCase();
    }
  }

  get nodeName(): string {
    return this.tagName;
  }

  /** Hydration compares it, also when `verifyHydration` runs it here. */
  get localName(): string {
    return this._lowerTag;
  }

  /** A quick way for hydration to see that nothing differs. Without an answer it looks at each part. */
  isEqualNode(): boolean {
    return false;
  }

  // ---- attributes ----

  setAttribute(name: string, value: string): void {
    // Browsers reject these names with InvalidCharacterError; the
    // serializer writes names verbatim, so accepting one here would let
    // attacker-influenced prop keys inject markup into SSR output.
    if (!isValidAttributeName(name)) {
      throw invalidCharacterError(`'${name}' is not a valid attribute name.`);
    }
    name = storedName(name);
    // These are kept apart, and must not be in the HTML twice.
    if (name === 'style') this.style = String(value);
    else if (name === 'class') this._className = String(value);
    else (this._attrs ??= new Map()).set(name, String(value));
  }

  /** The serializer writes the name with its prefix, and HTML parsers restore the namespace. */
  setAttributeNS(_ns: string | null, name: string, value: string): void {
    this.setAttribute(name, value);
  }

  getAttribute(name: string): string | null {
    name = storedName(name);
    if (name === 'style') return this._getCssText() || null;
    if (name === 'class') return this._className;
    if (!this._attrs) return null;
    const v = this._attrs.get(name);
    return v !== undefined ? v : null;
  }

  hasAttribute(name: string): boolean {
    return this.getAttribute(name) !== null;
  }

  removeAttribute(name: string): void {
    name = storedName(name);
    if (name === 'style') this.style = '';
    else if (name === 'class') this._className = null;
    else this._attrs?.delete(name);
  }

  /** Iterate all attributes — used by the serializer. */
  getAttributes(): Iterable<[string, string]> {
    return this._attrs ? this._attrs.entries() : EMPTY_ATTRS;
  }

  /** Internal fast access for serializer without allocating an iterator when empty. */
  _getAttrsMap(): Map<string, string> | null {
    return this._attrs;
  }

  /** Internal fast cssText read without lazily instantiating SStyle. */
  _getCssText(): string {
    return this._style ? this._style.cssText : '';
  }

  // ---- className / style / textContent / innerHTML ----

  get className(): string {
    return this._className ?? '';
  }

  set className(v: string) {
    this._className = v;
  }

  get style(): SStyle {
    return (this._style ??= new SStyle());
  }

  set style(v: string | SStyle) {
    if (typeof v === 'string') {
      if (!v && !this._style) return;
      (this._style ??= new SStyle()).cssText = v;
    } else {
      this._style = v;
    }
  }

  // HTMLElement.dataset — maps camelCase keys to data-* attributes
  // (el.dataset.fooBar → data-foo-bar). Lazy so elements that never touch
  // dataset pay nothing.
  private _dataset: DOMStringMap | null = null;
  get dataset(): DOMStringMap {
    if (!this._dataset) {
      const self = this;
      this._dataset = new Proxy({} as DOMStringMap, {
        get: (_t, prop) => {
          if (typeof prop !== 'string') return undefined;
          return self._attrs?.get('data-' + camelToKebab(prop));
        },
        set: (_t, prop, value) => {
          if (typeof prop !== 'string') return false;
          (self._attrs ??= new Map()).set('data-' + camelToKebab(prop), String(value));
          return true;
        },
        deleteProperty: (_t, prop) => {
          if (typeof prop !== 'string') return false;
          self._attrs?.delete('data-' + camelToKebab(prop));
          return true;
        },
        has: (_t, prop) => {
          if (typeof prop !== 'string') return false;
          return self._attrs !== null && self._attrs.has('data-' + camelToKebab(prop));
        },
      });
    }
    return this._dataset;
  }

  get textContent(): string {
    let out = '';
    for (const c of this.childNodes) {
      if (c.nodeType === TEXT_NODE) out += (c as SText).data;
      else if (c.nodeType === ELEMENT_NODE) out += (c as SElement).textContent;
    }
    return out;
  }

  set textContent(v: string) {
    if (v) {
      const t = new SText(v);
      t.parentNode = this;
      t._idx = 0;
      this.childNodes = [t];
    } else {
      this.childNodes = EMPTY_CHILD_NODES;
    }
  }

  get innerHTML(): string {
    const root: SNode = this instanceof STemplateElement ? this.content : this;
    let out = '';
    for (const c of root.childNodes) out += serializeForInner(c, this.tagName);
    return out;
  }

  set innerHTML(v: string) {
    this.childNodes = EMPTY_CHILD_NODES;
    if (this.tagName === 'TEMPLATE') {
      // <template>'s children live under .content.
      const content = (this as unknown as STemplateElement).content;
      content.childNodes = EMPTY_CHILD_NODES;
      parseHTMLInto(v, content);
      return;
    }
    parseHTMLInto(v, this);
  }

  // ---- cloning ----

  cloneNode(deep?: boolean): SElement {
    const clone = new SElement(this.tagName, this._lowerTag);
    if (this._attrs && this._attrs.size > 0) {
      clone._attrs = new Map(this._attrs);
    }
    clone._className = this._className;
    if (this._selected !== undefined) clone._selected = this._selected;
    if (this._style) {
      clone._style = this._style._clone();
    }
    if (deep && this.childNodes.length > 0) {
      const srcKids = this.childNodes;
      const n = srcKids.length;
      const dstKids = new Array<SNode>(n);
      for (let i = 0; i < n; i++) {
        const kid = srcKids[i]!.cloneNode(true);
        kid.parentNode = clone;
        kid._idx = i;
        dstKids[i] = kid;
      }
      clone.childNodes = dstKids;
    }
    return clone;
  }

  // ---- misc real-DOM shim hooks tolerated by runtime code ----

  querySelector(): SElement | null {
    // Selector lookups find nothing on the server.
    return null;
  }

  /**
   * Components that fork "adopted from SSR vs build fresh" via a
   * `root.querySelectorAll('.child')` length check land here on the
   * server (where there's no SSR cursor yet — we ARE the SSR pass).
   * Returning an empty NodeList-like array sends them through the
   * fresh-build branch, which is the right choice during SSR.
   */
  querySelectorAll(): SElement[] {
    return [];
  }

  /** Reflow-forcing read in transition.ts — return a stable sentinel. */
  get offsetHeight(): number {
    return 0;
  }

  /** classList is only used by transitions; return a no-op. */
  get classList(): { add(): void; remove(): void; toggle(): void; contains(): boolean } {
    return NOOP_CLASSLIST;
  }
}

/**
 * Properties that browsers keep in an attribute, by the attribute's name, so
 * that what a component sets in code (`input.type = 'checkbox'`) is in the HTML.
 * `value`, `checked`, `selected` and `muted` only start from theirs in a real
 * DOM. Here they write it, as the HTML carries the initial state.
 */
const REFLECTED_BOOLEANS: Record<string, string> = {
  hidden: 'hidden', disabled: 'disabled', readOnly: 'readonly', required: 'required',
  checked: 'checked', defaultChecked: 'checked', selected: 'selected', defaultSelected: 'selected',
  multiple: 'multiple', open: 'open', autofocus: 'autofocus', noValidate: 'novalidate',
  inert: 'inert', controls: 'controls', autoplay: 'autoplay', loop: 'loop',
  muted: 'muted', defaultMuted: 'muted', playsInline: 'playsinline', reversed: 'reversed',
  async: 'async', defer: 'defer', allowFullscreen: 'allowfullscreen',
};
const REFLECTED_STRINGS: Record<string, string> = {
  value: 'value', defaultValue: 'value', id: 'id', htmlFor: 'for', type: 'type', name: 'name',
  placeholder: 'placeholder', title: 'title', lang: 'lang', dir: 'dir', slot: 'slot', role: 'role',
  accessKey: 'accesskey', autocomplete: 'autocomplete', autocapitalize: 'autocapitalize',
  inputMode: 'inputmode', enterKeyHint: 'enterkeyhint', pattern: 'pattern', accept: 'accept',
  capture: 'capture', min: 'min', max: 'max', step: 'step', wrap: 'wrap', label: 'label',
  href: 'href', target: 'target', rel: 'rel', download: 'download', hreflang: 'hreflang',
  action: 'action', method: 'method', enctype: 'enctype', formAction: 'formaction',
  src: 'src', srcset: 'srcset', sizes: 'sizes', alt: 'alt', loading: 'loading',
  decoding: 'decoding', fetchPriority: 'fetchpriority', media: 'media', poster: 'poster',
  preload: 'preload', crossOrigin: 'crossorigin', referrerPolicy: 'referrerpolicy',
  integrity: 'integrity', allow: 'allow', srcdoc: 'srcdoc', useMap: 'usemap', kind: 'kind', srclang: 'srclang',
  scope: 'scope', headers: 'headers', abbr: 'abbr', cite: 'cite', dateTime: 'datetime',
  contentEditable: 'contenteditable', popover: 'popover',
};
const REFLECTED_NUMBERS: Record<string, string> = {
  tabIndex: 'tabindex', maxLength: 'maxlength', minLength: 'minlength', size: 'size',
  rows: 'rows', cols: 'cols', colSpan: 'colspan', rowSpan: 'rowspan', span: 'span',
  width: 'width', height: 'height', start: 'start', high: 'high', low: 'low', optimum: 'optimum',
};
/** Enumerated attributes that say "true" or "false". */
const REFLECTED_FLAGS: Record<string, string> = { draggable: 'draggable', spellcheck: 'spellcheck' };

function reflect(
  names: Record<string, string>,
  get: (el: SElement, attribute: string) => unknown,
  set: (el: SElement, attribute: string, value: unknown) => void,
): void {
  for (const [property, attribute] of Object.entries(names)) {
    Object.defineProperty(SElement.prototype, property, {
      configurable: true,
      get(this: SElement) { return get(this, attribute); },
      set(this: SElement, value: unknown) { set(this, attribute, value); },
    });
  }
}

reflect(REFLECTED_BOOLEANS, (el, name) => el.hasAttribute(name), (el, name, value) => {
  if (value) el.setAttribute(name, '');
  else el.removeAttribute(name);
});
const setString = (el: SElement, name: string, value: unknown): void => {
  if (value == null) el.removeAttribute(name);
  else el.setAttribute(name, String(value));
};
/** What a browser says while there is no attribute, by tag or for all others. */
const DEFAULTS: Record<string, Record<string, string | number>> = {
  type: { input: 'text', button: 'submit' },
  tabindex: { a: 0, button: 0, input: 0, select: 0, textarea: 0, '*': -1 },
  maxlength: { '*': -1 }, minlength: { '*': -1 }, size: { input: 20 }, start: { '*': 1 },
  rows: { '*': 2 }, cols: { '*': 20 }, colspan: { '*': 1 }, rowspan: { '*': 1 }, span: { '*': 1 },
};
const defaultOf = (el: SElement, name: string): string | number | undefined =>
  DEFAULTS[name]?.[el._lowerTag] ?? DEFAULTS[name]?.['*'];
reflect(REFLECTED_STRINGS, (el, name) => el.getAttribute(name) ?? defaultOf(el, name) ?? '', setString);
/** `value` and `defaultValue`, which are not an attribute of a `<select>`. */
for (const property of ['value', 'defaultValue']) {
  const { get, set } = Object.getOwnPropertyDescriptor(SElement.prototype, property)!;
  Object.defineProperty(SElement.prototype, property, {
    configurable: true,
    get(this: SElement) { return this._lowerTag === 'select' ? String(this._selected ?? '') : get!.call(this); },
    set(this: SElement, value: unknown) {
      if (this._lowerTag === 'select') this._selected = value;
      else set!.call(this, value);
    },
  });
}
reflect(REFLECTED_FLAGS, (el, name) => el.getAttribute(name) === 'true', setString);
reflect(
  REFLECTED_NUMBERS,
  (el, name) => Number(el.getAttribute(name) ?? defaultOf(el, name) ?? 0),
  setString,
);

const NOOP_CLASSLIST = {
  add() {},
  remove() {},
  toggle() {},
  contains() {
    return false;
  },
};

export class SDocumentFragment extends SNode {
  nodeType = DOCUMENT_FRAGMENT_NODE as typeof DOCUMENT_FRAGMENT_NODE;

  cloneNode(deep?: boolean): SDocumentFragment {
    const clone = new SDocumentFragment();
    if (deep) {
      for (const c of this.childNodes) clone.appendChild(c.cloneNode(true));
    }
    return clone;
  }
}

/**
 * <template> — `innerHTML = "..."` parses the input into `.content`
 * (a DocumentFragment), which is where the runtime's `_template()` reads
 * it from. Unlike a real `<template>`, `firstChild` on the element itself
 * also returns the parsed first child.
 */
class STemplateElement extends SElement {
  content: SDocumentFragment;

  constructor() {
    super('template');
    this.content = new SDocumentFragment();
  }

  get firstChild(): SNode | null {
    return this.content.firstChild ?? super.firstChild;
  }
}

// ---------------------------------------------------------------------------
// Document shim + install/uninstall
// ---------------------------------------------------------------------------

class SDocument {
  createElement(tag: string): SElement {
    if (tag.toLowerCase() === 'template') return new STemplateElement();
    return new SElement(tag);
  }

  /**
   * SVG-aware element creation. Imperative components that use inline
   * checkmarks / icons (Checkbox, Radio, Loader with <svg>) reach for
   * this. The shim ignores the namespace. Tag names are serialised in
   * lowercase; HTML parsers restore the case of SVG ones such as
   * `linearGradient`.
   */
  createElementNS(_ns: string, tag: string): SElement {
    return new SElement(tag);
  }

  createTextNode(data: string): SText {
    return new SText(data);
  }

  createComment(data: string): SComment {
    return new SComment(data);
  }

  createDocumentFragment(): SDocumentFragment {
    return new SDocumentFragment();
  }

  // No-op event APIs for `_delegate` — server never bubbles events.
  addEventListener(): void {}
  removeEventListener(): void {}
}

export interface ShimHandle {
  document: SDocument;
  restore(): void;
}

interface ActiveShim {
  document: SDocument;
  refs: number;
  teardown(): void;
}

let active: ActiveShim | null = null;

/**
 * Install the server DOM shim on `globalThis`. Reference-counted: calls
 * that overlap (concurrent requests, a prerender wrapping many renders)
 * share one shim, and the globals are only restored when the last
 * handle's `restore()` runs. Each handle's `restore()` is idempotent.
 */
export function installShim(): ShimHandle {
  const state = (active ??= createShim());
  state.refs++;
  let released = false;
  return {
    document: state.document,
    restore() {
      if (released) return;
      released = true;
      state.refs--;
      if (state.refs === 0 && active === state) {
        active = null;
        state.teardown();
      }
    },
  };
}

// Reusable stateless server document and hoisted global shim stubs.
// Sharing one SDocument instance across requests lets `_template()`'s
// `WeakMap<Document, Map<string, Node>>` cache hit across SSR renders.
const SHARED_SDOCUMENT = new SDocument();
const rafNoop = (_cb: FrameRequestCallback): number => 0;
const cafNoop = (_handle: number): void => undefined;
class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): unknown[] {
    return [];
  }
}
const matchMediaNoop = (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
});
const GLOBAL_ALIASES: ReadonlyArray<[string, unknown]> = [
  ['Node', SNode],
  ['Element', SElement],
  ['HTMLElement', SElement],
  ['Text', SText],
  ['Comment', SComment],
  ['DocumentFragment', SDocumentFragment],
  ['requestAnimationFrame', rafNoop],
  ['cancelAnimationFrame', cafNoop],
  ['requestIdleCallback', rafNoop],
  ['cancelIdleCallback', cafNoop],
  ['IntersectionObserver', NoopObserver],
  ['ResizeObserver', NoopObserver],
  ['MutationObserver', NoopObserver],
  ['matchMedia', matchMediaNoop],
];

function createShim(): ActiveShim {
  const globals = globalThis as unknown as Record<string, unknown>;
  const previousDocument = globals.document;
  const hadDocument = 'document' in globals;
  const doc = SHARED_SDOCUMENT;
  globals.document = doc;

  const previousGlobals: Array<{ name: string; had: boolean; prev: unknown }> = new Array(
    GLOBAL_ALIASES.length,
  );
  for (let i = 0; i < GLOBAL_ALIASES.length; i++) {
    const [name, ctor] = GLOBAL_ALIASES[i]!;
    previousGlobals[i] = {
      name,
      had: name in globals,
      prev: globals[name],
    };
    globals[name] = ctor;
  }

  return {
    document: doc,
    refs: 0,
    teardown() {
      if (hadDocument) globals.document = previousDocument;
      else delete globals.document;
      for (let i = 0; i < previousGlobals.length; i++) {
        const entry = previousGlobals[i]!;
        if (entry.had) globals[entry.name] = entry.prev;
        else delete globals[entry.name];
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Minimal HTML parser (for template.innerHTML)
// ---------------------------------------------------------------------------
//
// The compiler emits a narrow subset of HTML via `emitTemplateHTML()` in
// `packages/compiler/src/transform.ts`:
//   - open/close tags with optional attrs (values always double-quoted)
//   - boolean attrs (bare attr name)
//   - void elements: area, base, br, col, embed, hr, img, input, link, meta,
//     source, track, wbr
//   - text (already HTML-escaped)
//   - comment placeholders: <!>
// The parser also accepts full comments, any attribute quoting and numeric
// entities, because it handles user `innerHTML` and the rendered HTML that
// `verifyHydration` re-reads. It is not a general HTML parser.

/** Elements whose text is taken literally, with no entities. */
export function isRawTextElement(tag: string): boolean {
  return /^(?:script|style)$/i.test(tag);
}

export const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'source', 'track', 'wbr',
]);

function camelToKebab(s: string): string {
  return s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
}

function parseHTMLInto(html: string, parent: SNode): void {
  let i = 0;
  const n = html.length;
  const stack: SNode[] = [parent];
  const top = () => stack[stack.length - 1];

  while (i < n) {
    const c = html[i];
    if (c === '<') {
      // Comment: <!-- ... --> or <!> bare
      if (html[i + 1] === '!') {
        const closeDash = html.indexOf('-->', i);
        if (html[i + 2] === '-' && html[i + 3] === '-' && closeDash > 0) {
          const data = html.slice(i + 4, closeDash);
          top().appendChild(new SComment(data));
          i = closeDash + 3;
          continue;
        }
        // <!> marker emitted by the compiler as a placeholder — parse as empty comment.
        const closeBracket = html.indexOf('>', i);
        if (closeBracket > 0) {
          top().appendChild(new SComment(''));
          i = closeBracket + 1;
          continue;
        }
      }
      // Close tag
      if (html[i + 1] === '/') {
        const closeBracket = html.indexOf('>', i);
        if (closeBracket < 0) break;
        if (stack.length > 1) stack.pop();
        i = closeBracket + 1;
        continue;
      }
      // Open tag
      const openEnd = findTagEnd(html, i + 1);
      if (openEnd < 0) break;
      const raw = html.slice(i + 1, openEnd);
      const { tag, attrs, selfClosing } = parseOpenTag(raw);
      const el = top().appendChild(new SElement(tag)) as SElement;
      for (const [k, v] of attrs) {
        if (k === 'class') el.className = v;
        else if (k === 'style') el.style = v;
        else el.setAttribute(k, v);
      }
      i = openEnd + 1;
      if (selfClosing || VOID_ELEMENTS.has(tag.toLowerCase())) continue;
      if (isRawTextElement(tag)) {
        const close = new RegExp(`</${tag}[\\s/>]`, 'i').exec(html.slice(i));
        const text = html.slice(i, close ? i + close.index : n);
        if (text) el.appendChild(new SText(text));
        i += text.length;
        if (close) i = html.indexOf('>', i) + 1 || n;
        continue;
      }
      stack.push(el);
      // A line break right after these is not part of the text.
      if (html[i] === '\n' && /^(?:textarea|pre)$/i.test(tag)) i++;
      continue;
    }

    // Text run up to next `<`.
    const next = html.indexOf('<', i);
    const end = next < 0 ? n : next;
    const text = html.slice(i, end);
    if (text) top().appendChild(new SText(unescapeEntities(text)));
    i = end;
  }
}

function findTagEnd(html: string, from: number): number {
  let inQuote: string | null = null;
  for (let i = from; i < html.length; i++) {
    const c = html[i];
    if (inQuote) {
      if (c === inQuote) inQuote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      inQuote = c;
      continue;
    }
    if (c === '>') return i;
  }
  return -1;
}

function parseOpenTag(raw: string): { tag: string; attrs: Array<[string, string]>; selfClosing: boolean } {
  let i = 0;
  let selfClosing = false;
  // Tag name
  while (i < raw.length && /[A-Za-z0-9_\-]/.test(raw[i])) i++;
  const tag = raw.slice(0, i);
  const attrs: Array<[string, string]> = [];
  while (i < raw.length) {
    while (i < raw.length && /\s/.test(raw[i])) i++;
    if (i >= raw.length) break;
    if (raw[i] === '/') {
      selfClosing = true;
      i++;
      continue;
    }
    const nameStart = i;
    while (i < raw.length && !/[\s=/>]/.test(raw[i])) i++;
    const name = raw.slice(nameStart, i);
    if (!name) break;
    while (i < raw.length && /\s/.test(raw[i])) i++;
    if (raw[i] === '=') {
      i++;
      while (i < raw.length && /\s/.test(raw[i])) i++;
      const q = raw[i];
      if (q === '"' || q === "'") {
        const close = raw.indexOf(q, i + 1);
        if (close < 0) break;
        const value = raw.slice(i + 1, close);
        attrs.push([name, unescapeEntities(value)]);
        i = close + 1;
      } else {
        const vStart = i;
        while (i < raw.length && !/[\s>]/.test(raw[i])) i++;
        attrs.push([name, unescapeEntities(raw.slice(vStart, i))]);
      }
    } else {
      attrs.push([name, '']);
    }
  }
  return { tag, attrs, selfClosing };
}

export function unescapeEntities(s: string): string {
  if (s.indexOf('&') < 0) return s;
  // Numeric character references first (decimal and hex) so text copied
  // from syntax-highlighted output (Shiki emits `&#x3C;` for `<`)
  // round-trips cleanly through innerHTML → children → serializer.
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#([0-9]+);/g, (_, dec) =>
      String.fromCodePoint(parseInt(dec, 10)),
    )
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function serializeForInner(node: SNode, parentTag: string): string {
  if (node.nodeType === TEXT_NODE) {
    const { data } = node as SText;
    return isRawTextElement(parentTag) ? data : escapeText(data);
  }
  if (node.nodeType === COMMENT_NODE) return `<!--${escapeComment((node as SComment).data)}-->`;
  if (node.nodeType === ELEMENT_NODE) {
    const el = node as SElement;
    const tag = el._lowerTag;
    let out = `<${tag}`;
    if (el.className) out += ` class="${escapeAttr(el.className)}"`;
    const cssText = el._getCssText();
    if (cssText) out += ` style="${escapeAttr(cssText)}"`;
    const attrs = el._getAttrsMap();
    if (attrs && attrs.size > 0) {
      for (const [k, v] of attrs) {
        out += v === '' ? ` ${k}` : ` ${k}="${escapeAttr(String(v))}"`;
      }
    }
    out += '>';
    if (!VOID_ELEMENTS.has(tag)) {
      for (const c of el.childNodes) out += serializeForInner(c, tag);
      out += `</${tag}>`;
    }
    return out;
  }
  return '';
}
