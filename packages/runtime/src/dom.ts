/**
 * Low-level DOM helpers used by the compiled JSX output.
 * These are the runtime functions that the compiler emits calls to.
 */

import { _isStaticEffect, renderEffect, suppressLeakTracking } from '@mikata/reactivity';
import { hydration, isHydrating, withoutHydration } from './hydration';
import { isSSR } from './env';
import { currentNode, followNodes, noteIsSlot, parentOfMarker, placeNode, removeNode, setContent } from './replaced-nodes';
import { _svgAttributeName } from './svg-names';

// Matches `<script`, `javascript:`, or inline `onXxx=` handlers - the three
// common XSS shapes people paste into innerHTML without thinking.
const SUSPICIOUS_INNER_HTML = /<script\b|javascript:|\son\w+\s*=/i;

/**
 * Resolve class value from string, object, array, or mix.
 *   resolveClass('foo')                    → 'foo'
 *   resolveClass({ active: true, hidden: false }) → 'active'
 *   resolveClass(['foo', { bar: true }])   → 'foo bar'
 */
function resolveClass(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value) return '';
  if (Array.isArray(value)) {
    let out = '';
    for (let i = 0; i < value.length; i++) {
      const part = resolveClass(value[i]);
      if (part) out = out ? `${out} ${part}` : part;
    }
    return out;
  }
  if (typeof value === 'object') {
    let out = '';
    const record = value as Record<string, unknown>;
    for (const k in record) {
      if (Object.prototype.hasOwnProperty.call(record, k) && record[k]) {
        out = out ? `${out} ${k}` : k;
      }
    }
    return out;
  }
  return String(value);
}

/** Bounded cache of camelCase -> kebab-case CSS property names. */
const KEBAB_CACHE = new Map<string, string>();
const MAX_KEBAB_CACHE = 512;

function toCssProperty(prop: string): string {
  let cached = KEBAB_CACHE.get(prop);
  if (cached !== undefined) return cached;
  cached = prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
  if (KEBAB_CACHE.size >= MAX_KEBAB_CACHE) {
    KEBAB_CACHE.delete(KEBAB_CACHE.keys().next().value!);
  }
  KEBAB_CACHE.set(prop, cached);
  return cached;
}

/** Previous CSS property values set by each element's last style object. */
const STYLE_OBJECT_VALUES = new WeakMap<HTMLElement, Map<string, string>>();

/**
 * Apply a style object to an element in a single pass, skipping unchanged
 * values and removing properties that disappeared from the previous object.
 */
function applyStyleObject(el: HTMLElement, styles: Record<string, unknown>): void {
  const prev = STYLE_OBJECT_VALUES.get(el);
  const style = el.style;
  if (!prev) {
    const map = new Map<string, string>();
    for (const prop in styles) {
      if (!Object.prototype.hasOwnProperty.call(styles, prop)) continue;
      const val = styles[prop];
      const cssProp = toCssProperty(prop);
      if (val == null || val === false) {
        style.removeProperty(cssProp);
      } else {
        const str = String(val);
        style.setProperty(cssProp, str);
        map.set(cssProp, str);
      }
    }
    STYLE_OBJECT_VALUES.set(el, map);
    return;
  }

  const next = new Map<string, string>();
  for (const prop in styles) {
    if (!Object.prototype.hasOwnProperty.call(styles, prop)) continue;
    const val = styles[prop];
    const cssProp = toCssProperty(prop);
    if (val == null || val === false) {
      if (prev.has(cssProp)) style.removeProperty(cssProp);
    } else {
      const str = String(val);
      if (prev.get(cssProp) !== str) {
        style.setProperty(cssProp, str);
      }
      next.set(cssProp, str);
    }
  }

  for (const cssProp of prev.keys()) {
    if (!next.has(cssProp)) {
      style.removeProperty(cssProp);
    }
  }

  STYLE_OBJECT_VALUES.set(el, next);
}

/** Specialized compiler helper for `class` / `className`. */
export function _setClass(el: HTMLElement, value: unknown): void {
  const next = resolveClass(value);
  const current: unknown = el.className;
  if (current === next) return;
  // It is a read-only object on SVG elements.
  if (typeof current === 'string') el.className = next;
  else if (el.getAttribute('class') !== next) el.setAttribute('class', next);
}

/** Specialized compiler helper for `style`. */
export function _setStyle(el: HTMLElement, value: unknown): void {
  if (typeof value === 'string') {
    if (el.style.cssText !== value) el.style.cssText = value;
    STYLE_OBJECT_VALUES.delete(el);
  } else if (typeof value === 'object' && value !== null) {
    applyStyleObject(el, value as Record<string, unknown>);
  } else if (value == null || value === false) {
    if (el.style.cssText) el.style.cssText = '';
    STYLE_OBJECT_VALUES.delete(el);
  }
}

/**
 * Attributes that say "true" or "false". Without `aria-pressed`, a button is not
 * a toggle button, and an empty `draggable` means "auto". The compiler has the
 * same ones.
 */
const WORD_ATTRIBUTES = /^(?:aria-.*|draggable|spellcheck|contenteditable)$/i;

/** For attributes: a boolean as a word, if the attribute needs that, and any other value as it is. */
export function _attributeValue(name: string, value: unknown): unknown {
  return typeof value === 'boolean' && WORD_ATTRIBUTES.test(name) ? String(value) : value;
}

/**
 * Specialized compiler helper for plain HTML attributes (`data-*`, `aria-*`).
 * Most booleans add or remove the attribute, as in `[data-active]`.
 */
export function _setAttr(el: HTMLElement, key: string, value: unknown): void {
  const text = _attributeValue(key, value);
  if (text == null || text === false) {
    el.removeAttribute(key);
  } else {
    el.setAttribute(key, text === true ? '' : String(text));
  }
}

/** Props and the attributes they stand for. */
const ATTRIBUTE_NAMES: Record<string, string> = {
  className: 'class',
  htmlFor: 'for',
  acceptCharset: 'accept-charset',
  httpEquiv: 'http-equiv',
};

/** Properties that are kept in an attribute with another name, besides those. */
const DEFAULT_NAMES: Record<string, string> = {
  defaultValue: 'value',
  defaultChecked: 'checked',
  defaultMuted: 'muted',
  defaultSelected: 'selected',
};

/**
 * Set a DOM property to undefined or null. Most strings and numbers would turn
 * into "undefined" and 0, so their attribute is removed.
 */
function unsetProp(el: HTMLElement, key: string, value: null | undefined): void {
  const props = el as unknown as Record<string, unknown>;
  const tag = el.localName;
  const before = props[key];
  const names = Object.hasOwn(DEFAULT_NAMES, key) ? DEFAULT_NAMES : ATTRIBUTE_NAMES;
  const attribute = Object.hasOwn(names, key) ? names[key]! : key;
  // The HTML of the server has the value of a textarea as its text.
  const hadValue = tag === 'textarea' ? !!el.textContent : el.hasAttribute(attribute);
  const assign = (next: unknown): void => {
    try {
      Reflect.set(el, key, next);
    } catch {
      // The setter rejected the value.
    }
  };
  const remove = (): void => {
    el.removeAttribute(attribute);
    // The server's DOM has the names in lower case, and SVG has both.
    if (attribute !== attribute.toLowerCase()) el.removeAttribute(attribute.toLowerCase());
  };

  if (typeof before !== 'string' || key.startsWith('aria')) assign(value);
  remove();
  if (typeof before !== 'string') return;
  // What is left is not in the attribute.
  if (tag.includes('-')) {
    if (before && props[key] === before) assign(value);
    return;
  }
  const isTyped = key === 'value' && (tag === 'input' || tag === 'textarea' || tag === 'select');
  // The user may have typed before hydration, in an input that the server gave no value.
  if (isTyped && tag !== 'select' && isHydrating() && !hadValue) return;
  if ((isTyped || key === 'innerText' || (key === 'defaultValue' && tag === 'textarea')) && props[key] !== '') {
    assign('');
    remove();
  }
}

/**
 * Create a DOM element.
 */
export function _createElement(tag: string): HTMLElement {
  return document.createElement(tag);
}

/**
 * Hydration-aware element builder for hand-written components that
 * assemble their DOM with `document.createElement` + `appendChild`
 * instead of JSX.
 *
 * A plain `document.createElement` bypasses the adoption cursor: on
 * hydration the component would wire its effects to a fresh orphan and
 * leave the server's element in the DOM with no handlers.
 *
 * Usage:
 *   return adoptElement('button', (el) => {
 *     renderEffect(() => { el.className = mergeClasses(...); });
 *     adoptElement('span', (label) => {
 *       renderEffect(() => { label.textContent = props.text; });
 *     });
 *     // no appendChild — nested adoptElement auto-attaches to `el`
 *   });
 *
 * Children created by nested `adoptElement` calls inside `setup` are
 * auto-attached to the outer element. On the client render path they
 * get appended. During hydration they're adopted in place from the
 * server output (and auto-attach is a no-op since they're already
 * there). This matches how JSX compilation handles parent/child wiring
 * — the user never writes `appendChild` manually.
 *
 * A tag mismatch during hydration throws in dev. In production it falls
 * back to a fresh element, so one drifted node doesn't take the whole
 * page down. Running out of server nodes creates a fresh element in both
 * modes: the client may legitimately render more than the server did.
 */
export function adoptElement<T extends HTMLElement = HTMLElement>(
  tag: string,
  setup?: (el: T) => void,
): T {
  const h = isHydrating() ? hydration! : null;
  const claimed = h?.claimElement(tag);
  const el = (claimed ?? document.createElement(tag)) as T;
  const rootClass = claimed && h!.rootClass(claimed);

  // Auto-attach a new element to the enclosing `adoptElement` setup's one.
  // Adopted nodes are already in place, possibly inside a plain element
  // between the two, so they must not move.
  const parent = currentSetupParent();
  if (parent && !el.parentNode) {
    // The server may have nodes for what comes after a new element.
    if (h?.currentFrameParent() === parent) h.insertAtCursor(el);
    else parent.appendChild(el);
  }

  if (setup) {
    h?.pushFrame(el, 0);
    setupStack.push(el);
    try {
      setup(el);
    } finally {
      setupStack.pop();
      h?.popFrame();
    }
  }
  if (rootClass !== undefined) h!.checkRootClass(el, tag, rootClass);
  return el;
}

// Tracks the innermost `adoptElement(_, setup)` element so nested
// `adoptElement` calls can auto-attach. A parallel array to the
// adoption frame stack, but specific to the setup callback scope.
// `null` marks content that belongs to no setup element yet (`_detached`).
const setupStack: (HTMLElement | null)[] = [];
function currentSetupParent(): HTMLElement | null {
  return setupStack.length ? setupStack[setupStack.length - 1]! : null;
}

/**
 * Compiler helper for JSX in a component prop. The component decides where the
 * node goes, so it neither attaches to the enclosing `adoptElement` setup nor
 * claims a server node (see `buildDetached`). Components also use it to read a
 * prop that decides which elements they create.
 */
export function _detached<T>(build: () => T): T {
  return withoutSetupParent(() => (isHydrating() ? hydration!.buildDetached(build) : build()));
}

/** Run `build`, and keep what it builds out of the enclosing `adoptElement` setup's element. */
export function withoutSetupParent<T>(build: () => T): T {
  setupStack.push(null);
  try {
    return build();
  } finally {
    setupStack.pop();
  }
}

/**
 * Run `build`. If it throws, take back what `adoptElement` calls inside it
 * attached to the enclosing setup element, since nobody will place it.
 */
export function detachOnThrow<T>(build: () => T): T {
  const parent = currentSetupParent();
  const last = parent?.lastChild;
  try {
    return build();
  } catch (err) {
    // Adopted nodes were in the page before, so they stay.
    if (parent && !isHydrating()) {
      while (parent.lastChild && parent.lastChild !== last) parent.removeChild(parent.lastChild);
    }
    throw err;
  }
}

/**
 * Compiler helper for text or an expression with JSX siblings in a component's
 * children or a fragment. The siblings claim server nodes in order, so text, or
 * a node passed in from a prop, has to take its place before the next one is
 * built. Returns `value`, with the server's nodes for its text.
 */
export function _placed(value: unknown): unknown {
  // Whoever gets a function decides whether to run it.
  return isHydrating() && typeof value !== 'function' ? hydration!.placeValue(value) : value;
}

const CHILD_MARKER = 'child';

/**
 * Compiler helper for an expression in the children of a component or fragment
 * that may read signals: `<Card>{count()}<Input /></Card>`. Nobody runs such a
 * list again, as that would rebuild the siblings too, so the expression updates
 * its own nodes. They end at a marker, like the rows of `each()`. Returns the
 * plain value of an expression that reads no signals.
 */
export function _child(read: () => unknown): unknown {
  let value: unknown;
  let nodes: Node[] = [];
  let marker: Comment | null = null;
  const hydrating = isHydrating();

  const dispose = renderEffect(() => {
    if (!marker) {
      value = hydrating ? hydration!.withinList(CHILD_MARKER, () => _placed(read())) : read();
      return;
    }
    const next = read();
    const text = nodes.length === 1 && nodes[0]!.nodeType === 3 ? (nodes[0] as Text) : null;
    if (text && (typeof next === 'string' || typeof next === 'number')) {
      if (text.data !== String(next)) text.data = String(next);
      return;
    }
    const all = resolveNodes(next);
    if (all.length === nodes.length && all.every((node, i) => node === nodes[i])) return;
    const parent = parentOfMarker(marker);
    takeOut(nodes, parent);
    nodes = followNodes(unpackFragments(all));
    for (const node of [...nodes]) placeNode(parent, node, marker);
  });
  // A function may be a render prop.
  if (_isStaticEffect(dispose) || typeof value === 'function') return value;

  marker = document.createComment(CHILD_MARKER);
  setContent(marker, () => nodes);
  if (hydrating) {
    nodes = followNodes(hydration!.placeChild(value, marker));
    return marker;
  }
  const fragment = document.createDocumentFragment();
  const placed = resolveNodes(value);
  nodes = followNodes(unpackFragments(placed));
  for (const node of [...nodes]) placeNode(fragment, node, null);
  fragment.appendChild(marker);
  return fragment;
}

/** For components that look at their children: the nodes that `value` stands for. */
export function _nodesOf(value: unknown): Node[] {
  const nodes = resolveNodes(Array.isArray(value) ? value.filter((item) => typeof item !== 'function') : value);
  if (isHydrating()) return hydration!.unpackAdopted(nodes).flatMap(hydration!.getAdoptedNodes);
  return nodes.flatMap((node) => (node.nodeType === 11 ? [...node.childNodes] : node));
}

/** Place detached nodes at the cursor. Returns the nodes `value` stands for. */
export function placeAll(value: unknown): Node[] {
  const nodes = resolveNodes(value);
  return isHydrating() ? hydration!.placeNodes(nodes) : nodes;
}

/**
 * For components, while hydrating: make the children that `read` returns the
 * only ones in `parent` between what its `adoptElement` setup created before
 * them and the `following` elements that it always creates after them.
 */
export function _hydrateChildren(parent: Node, read: () => unknown, following = 0): void {
  hydration!.hydrateChildren(parent, read, following);
}

/** Compiler helper for `ref`. Notes what it adds to `el`, which hydration has to leave alone. */
export function _ref<T extends Element>(el: T, ref: (el: T) => void): void {
  if (isHydrating()) hydration!.hydrateRef(el, ref);
  else ref(el);
}

/**
 * Select the options of a `<select>` whose value is in `value`, all of them if it is
 * an array. As the default, they get the `selected` attribute, like in the
 * server's HTML. It is left alone where it is right: what the user chose stays.
 */
function selectOptions(el: HTMLSelectElement, value: unknown, isDefault: boolean): void {
  const property = isDefault ? 'defaultSelected' : 'selected';
  const isMany = Array.isArray(value);
  const values: string[] = value == null ? [] : isMany ? value.map(String) : [String(value)];
  let isFound = false;
  for (const option of el.options) {
    const isSelected: boolean = (isMany || !isFound) && values.includes(option.value);
    isFound ||= isSelected;
    if (option[property] !== isSelected) option[property] = isSelected;
  }
}

/** The value of a `<select>` whose options can change, and whether the user has chosen since it was set. */
interface KeptSelect { props: Map<string, unknown>; isChosen: boolean }
const keptSelects = new WeakMap<Element, KeptSelect>();

function setSelectValue(el: HTMLSelectElement, key: string, value: unknown): void {
  const kept = keptSelects.get(el);
  if (kept) {
    kept.isChosen = false;
    if (value == null) kept.props.delete(key);
    else kept.props.set(key, value);
  }
  if (key === 'defaultValue' || Array.isArray(value)) selectOptions(el, value, key === 'defaultValue');
  else if (value == null) unsetProp(el, key, value);
  else el.value = String(value);
}

/**
 * Compiler helper for a `<select>` with a value and options that can change, as when
 * they load later. The browser selects the first one then, so this sets the value
 * again, unless the user chose another one. Runs before its attributes are set.
 */
export function _keepSelected(el: HTMLSelectElement): void {
  // The server marks the option in its HTML.
  if (!('options' in el)) return;
  const kept: KeptSelect = { props: new Map(), isChosen: false };
  keptSelects.set(el, kept);
  // Before the handler of the app, which may set the value.
  el.addEventListener('change', () => { kept.isChosen = true; }, true);
  new MutationObserver(() => {
    if (kept.isChosen) return;
    for (const [key, value] of kept.props) setSelectValue(el, key, value);
  }).observe(el, { childList: true, subtree: true, characterData: true, attributeFilter: ['value'] });
}

/**
 * Set a property/attribute on an element.
 * Handles the common cases: className, style, boolean attrs, etc.
 */
export function _setProp(
  el: HTMLElement,
  key: string,
  value: unknown
): void {
  if (key === 'ref') {
    // ref callback or ref object
    if (typeof value === 'function') {
      _ref(el, value as (el: HTMLElement) => void);
    } else if (value && typeof value === 'object' && 'current' in value) {
      (value as { current: HTMLElement | null }).current = el;
    }
    return;
  } else if (key === 'class' || key === 'className') {
    _setClass(el, value);
  } else if (key === 'style') {
    _setStyle(el, value);
  } else if (key === 'innerHTML' || key === 'textContent') {
    if (__DEV__ && key === 'innerHTML' && typeof value === 'string' && SUSPICIOUS_INNER_HTML.test(value)) {
      console.warn(
        '[mikata] innerHTML contains content that looks like a script or inline event handler. ' +
        'Use textContent or sanitize the input - innerHTML bypasses all escaping.'
      );
    }
    (el as any)[key] = value ?? '';
  } else if ((key === 'value' || key === 'defaultValue') && el.localName === 'select' && 'options' in el) {
    // The DOM has no default for it, and takes no array. The server's elements have no `options`, and take both.
    setSelectValue(el as HTMLSelectElement, key, value);
  } else if (value == null && key in el) {
    unsetProp(el, key, value);
  } else if (key in el) {
    // DOM property. Most of those of SVG elements are read-only. An assignment
    // only reports that in strict mode, which a bundle may not be in.
    let written = false;
    try {
      written = Reflect.set(el, key, value);
    } catch {
      // The setter rejected the value.
    }
    if (!written) _setAttr(el, key, value === true ? 'true' : value);
  } else if (key === 'xlink:href' && value != null && typeof value !== 'boolean') {
    // Browsers ignore it without its namespace.
    el.setAttributeNS('http://www.w3.org/1999/xlink', key, String(value));
  } else {
    _setAttr(el, key, value);
  }
}

/**
 * Comment the server leaves for a slot that rendered nothing. Compiled code
 * finds slots by position, so an empty one still has to occupy a node.
 */
export const EMPTY_SLOT = 'slot';

/** Whether nothing of `node` ends up in the HTML. */
export function isEmpty(node: Node): boolean {
  if (node.nodeType === 11) return [...node.childNodes].every(isEmpty);
  return node.nodeType === 3 && !(node as Text).data;
}

/**
 * Server only: keep the slot's template marker in the HTML while it is empty.
 * Returns whether it is, since the marker is then the one node of the slot.
 */
function markEmptySlot(marker: Node | undefined, nodes: Node[]): boolean {
  if (!isSSR() || marker?.nodeType !== 8) return false;
  const empty = nodes.every(isEmpty);
  (marker as Comment).data = empty ? EMPTY_SLOT : '';
  return empty;
}

/** Whether `node`, or the first or last child of a fragment, is text. */
function hasTextAt(end: 'firstChild' | 'lastChild', node: Node): boolean {
  const edge = node.nodeType === 11 ? node[end] : node;
  return edge?.nodeType === 3;
}

/**
 * Server only: whether `nodes` starts or ends with text that sits next to other
 * text. The browser parses adjacent text as one node, which would leave the
 * slot without a node of its own.
 */
function mergesWithText(marker: Node | undefined, nodes: Node[]): boolean {
  if (!isSSR() || !marker || nodes.length !== 1) return false;
  const [node] = nodes;
  const starts = hasTextAt('firstChild', node);
  const ends = hasTextAt('lastChild', node);
  if (!starts && !ends) return false;
  // Unnamed markers are dropped from the HTML, so look past them.
  const dropped = (node: Node | null) => node?.nodeType === 8 && !(node as Comment).data;
  let before = marker.previousSibling;
  while (dropped(before)) before = before!.previousSibling;
  let after = marker.nextSibling;
  while (dropped(after)) after = after!.nextSibling;
  return (starts && before?.nodeType === 3) || (ends && after?.nodeType === 3);
}

/**
 * Server only: whether `nodes` would fill a slot the template reserved one node
 * for, and so need a `<mkt-slot>` around them. A fragment (`each()`, keepAlive
 * `show()`) counts by its children. When nothing follows the slot, it only needs
 * one if it starts with a row or branch in a `<mkt-slot>`, which the client would
 * take for the slot around all of it.
 */
function needsSlot(nodes: Node[], marker: Node | undefined): boolean {
  if (!marker || !isSSR()) return false;
  if (nodes.length > 1) return true;
  const node = nodes[0];
  if (node?.nodeType !== 11 || node.firstChild === node.lastChild) return false;
  return !!marker.nextSibling || isMktSlot(node.firstChild);
}

/** Server only: a slot that hydration takes off again (see `leaveSlot`). */
function createPositionSlot(nodes: Node[]): HTMLElement {
  const slot = document.createElement('mkt-slot') as HTMLElement & { _role?: string };
  // Not noted as a slot, or it would be unwrapped in an `<option>` or the like. It is
  // written as comments there.
  slot._role = 'position';
  for (const node of nodes) placeNode(slot, node, null);
  return slot;
}

export function createSlot(nodes: Node[]): HTMLElement {
  const slot = document.createElement('mkt-slot');
  slot.setAttribute('style', 'display:contents');
  noteIsSlot(slot);
  for (const node of nodes) placeNode(slot, node, null);
  return slot;
}

/**
 * `nodes` with the children of its fragments, which empty themselves when they
 * are inserted.
 */
export function unpackFragments(nodes: Node[], childrenOf = (fragment: Node): Node[] => [...fragment.childNodes]): Node[] {
  if (nodes.every((node) => node.nodeType !== 11)) return nodes;
  const from: (Node | undefined)[] = [];
  const unpacked = nodes.flatMap((node) => {
    const isFragment = node.nodeType === 11;
    const children = isFragment ? childrenOf(node) : [node];
    for (const _ of children) from.push(isFragment ? node : undefined);
    return children;
  });
  fragmentsOf.set(unpacked, from);
  return unpacked;
}

/** By a list from `unpackFragments`: the fragment that the node at each index was in. */
const fragmentsOf = new WeakMap<Node[], (Node | undefined)[]>();

/**
 * Empty a slot with `nodes` in `parent`. Those of a fragment go back into it, so
 * that there is something in it if it is shown again: `{open() ? body : null}`.
 */
export function takeOut(nodes: Node[], parent: Node): void {
  // The first run of every slot comes here.
  if (nodes.length === 0) return;
  const from = fragmentsOf.get(nodes);
  nodes.slice().forEach((node, i) => {
    if (node.parentNode !== parent) return;
    if (from?.[i]) placeNode(from[i], node, null);
    else removeNode(node);
  });
  // Emptied, it no longer counts as a holder of those nodes.
  nodes.length = 0;
}

/**
 * Server only: when the marker of an empty list fills a slot the template
 * reserved one node for, hold it, so that it gets a `<mkt-slot>` once the list
 * has rows (see `growOnServer`). `nodes` are unpacked.
 */
function reserveSlot(marker: Node | undefined, nodes: Node[]): void {
  if (isSSR() && marker?.nextSibling && nodes.length === 1) followNodes(nodes);
}

/** What a dynamic slot shows, and where. */
export interface SlotState {
  nodes: Node[];
  /** What its nodes go in front of. */
  anchor: Node | undefined;
  /** It was hydrated without a marker, so each run looks for the anchor. */
  needsAnchor: boolean;
}

/**
 * Insert a child into a parent element. Handles static values,
 * reactive expressions (functions), arrays, and nodes. The compiler passes
 * `isLast` for a slot that no sibling follows.
 */
export function _insert(
  parent: HTMLElement,
  accessor: (() => unknown) | unknown,
  marker?: Node,
  isLast = marker === undefined,
): void {
  if (typeof accessor === 'function') {
    /** The value, also if the accessor chose a getter (`cond ? <b /> : count`). */
    const read = (): unknown => {
      let value = (accessor as () => unknown)();
      while (typeof value === 'function') value = value();
      return value;
    };
    // Reactive child - set up an effect
    const state: SlotState = { nodes: [], anchor: marker, needsAnchor: false };
    let firstRun = true;
    // On the server, several nodes at a slot with siblings go in a
    // `<mkt-slot>`. Without it the HTML has N nodes where the template
    // reserved 1, so the client's index-based navigation
    // (`.firstChild.nextSibling×K`) walks onto the wrong node for every
    // static sibling that follows.
    let slot: HTMLElement | null = null;

    renderEffect(() => {
      if (firstRun) {
        firstRun = false;
        if (isHydrating()) {
          hydration!.hydrateInsert(parent, read, marker, isLast, state);
          return;
        }
      }
      const value = read();
      const currentNodes = state.nodes;

      // Fast path for non-hydrating primitive text updates when a single
      // Text node is already mounted outside a `<mkt-slot>`: mutate `.data`
      // directly without calling `resolveNodes` / `createTextNode`.
      if (
        !slot &&
        currentNodes.length === 1 &&
        (typeof value === 'string' || typeof value === 'number')
      ) {
        const existingNode = currentNodes[0]!;
        if (existingNode.nodeType === 3 && existingNode.parentNode === parent) {
          const nextText = String(value);
          if ((existingNode as Text).data !== nextText) {
            (existingNode as Text).data = nextText;
          }
          return;
        }
      }

      const newNodes = resolveNodes(value);
      const empty = markEmptySlot(marker, newNodes);

      // Once the server has a slot, all updates happen inside it.
      if (slot) {
        while (slot.firstChild) slot.removeChild(slot.firstChild);
        for (const node of newNodes) placeNode(slot, node, null);
        state.nodes = newNodes;
        return;
      }

      // Text-node fast path: single existing text node + single new
      // text node → mutate `.data` in place. Keeps the per-update cost
      // of `{signal()}`-style reactive text at one DOM write, matching
      // the template text-bake path. Only applies outside the slot
      // wrapper and when the existing node is still attached.
      if (
        !slot &&
        currentNodes.length === 1 &&
        (currentNodes[0] as Node).nodeType === 3 &&
        (currentNodes[0] as Node).parentNode === parent &&
        newNodes.length === 1 &&
        (newNodes[0] as Node).nodeType === 3
      ) {
        const existing = currentNodes[0] as Text;
        const next = newNodes[0] as Text;
        if (existing.data !== next.data) existing.data = next.data;
        return;
      }

      // The server's HTML has no marker for this slot, and what follows may
      // have swapped its own nodes, so look where the slot is now. If no
      // node of ours will be left to tell, leave a marker like the client's.
      const unpacked = unpackFragments(newNodes);
      if (state.needsAnchor) {
        const last = currentNodes[currentNodes.length - 1];
        if (last?.parentNode === parent) {
          state.anchor = last.nextSibling ?? undefined;
          if (unpacked.length === 0) {
            state.needsAnchor = false;
            state.anchor = parent.insertBefore(document.createComment(''), last.nextSibling);
          }
        }
      }

      // Clear the previous render's nodes before deciding the next
      // placement. Doing this before the wrapper branch keeps the
      // parent's child list in a known state — important because the
      // eventual `insertBefore(slot, anchor)` below needs `anchor` to
      // still be a valid sibling.
      takeOut(currentNodes, parent);

      const anchor =
        state.anchor && state.anchor.parentNode === parent
          ? state.anchor
          : null;

      // Server only: keep one node per dynamic slot in the HTML. Text that
      // would merge with its neighbour gets a wrapper too.
      if (!empty && (needsSlot(newNodes, marker) || mergesWithText(marker, newNodes))) {
        slot = createPositionSlot(newNodes);
        if (anchor) {
          parent.insertBefore(slot, anchor);
        } else {
          parent.appendChild(slot);
        }
        state.nodes = newNodes;
        state.anchor = undefined;
        return;
      }

      state.nodes = unpacked;
      // On the server a held marker gets a slot, which a list that is not a
      // branch's root only needs when something follows it.
      if (!isSSR() || unpacked === newNodes) followNodes(unpacked);
      else reserveSlot(marker, unpacked);
      // Placing a node may replace it.
      for (const node of [...newNodes]) placeNode(parent, node, anchor);
    });
  } else {
    // Static insert. During hydration, the server already emitted these nodes.
    if (isHydrating()) {
      _insertNode(parent, () => accessor, marker, isLast);
      return;
    }
    let nodes = resolveNodes(accessor);
    const empty = markEmptySlot(marker, nodes);
    if (!empty && (needsSlot(nodes, marker) || mergesWithText(marker, nodes))) {
      nodes = [createPositionSlot(nodes)];
    }
    reserveSlot(marker, unpackFragments(nodes));
    for (const node of nodes) placeNode(parent, node, marker ?? null);
  }
}

/**
 * Insert a static component or fragment child into `parent` without creating
 * an auto-disposed `renderEffect`. The callback runs after pushing the
 * hydration frame for `parent` (so child `cloneNode()` calls adopt from the
 * right server slot). `isLast` is as for `_insert`.
 */
export function _insertNode(
  parent: HTMLElement,
  render: () => unknown,
  marker?: Node,
  isLast = marker === undefined,
): void {
  if (isHydrating()) {
    hydration!.hydrateNode(parent, render, marker, isLast);
    return;
  }

  const value = render();
  if (isNodeLike(value)) {
    const node = value as Node;
    if (marker) {
      const wrap =
        !markEmptySlot(marker, [node]) &&
        ((isSSR() && node.nodeType === 11 && node.childNodes.length > 1) ||
          mergesWithText(marker, [node]));
      if (wrap) {
        parent.insertBefore(createPositionSlot([node]), marker);
      } else {
        reserveSlot(marker, unpackFragments([node]));
        placeNode(parent, node, marker);
      }
    } else {
      placeNode(parent, node, null);
    }
    return;
  }

  let nodes = resolveNodes(value);
  const empty = markEmptySlot(marker, nodes);
  if (!empty && (needsSlot(nodes, marker) || mergesWithText(marker, nodes))) {
    nodes = [createPositionSlot(nodes)];
  }
  for (const node of nodes) placeNode(parent, node, marker ?? null);
}

/**
 * Compiler helper for the content of an element that holds plain text only,
 * like `<title>`. Nothing in the HTML can tell its `parts` apart, so the
 * server's text is replaced when it is hydrated.
 */
export function _insertText(parent: HTMLElement, parts: unknown[]): void {
  if (isHydrating()) {
    parent.textContent = '';
    withoutHydration(() => _insertText(parent, parts));
    return;
  }
  for (const part of parts) {
    if (typeof part === 'string') parent.appendChild(document.createTextNode(part));
    else _insert(parent, part, parent.appendChild(document.createComment('')));
  }
}

/**
 * Identify the `<mkt-slot>` wrapper emitted around multi-node dynamic
 * content and multi-root control-flow branches.
 */
export function isMktSlot(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  if ((node as Node).nodeType !== 1) return false;
  const tag = (node as Element).tagName;
  return typeof tag === 'string' && tag.toUpperCase() === 'MKT-SLOT';
}

/**
 * Resolve a value into DOM nodes.
 *
 * Uses a duck-type check (`nodeType` is present) instead of `instanceof Node`
 * so the `@mikata/server` DOM shim — which installs its own node classes on
 * `globalThis.document` — flows through unchanged. In the browser every real
 * Node has `nodeType`, so the check is equivalent.
 */
export function resolveNodes(value: unknown): Node[] {
  if (value == null || typeof value === 'boolean') return [];
  if (isNodeLike(value)) return [currentNode(value as Node)];
  if (Array.isArray(value)) return value.flatMap(resolveNodes);
  if (typeof value === 'function') return resolveNodes(_child(value as () => unknown));
  // String/number → text node
  return [document.createTextNode(String(value))];
}

export function isNodeLike(v: unknown): boolean {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as { nodeType?: unknown }).nodeType === 'number'
  );
}

/**
 * Create a DocumentFragment from an array of children.
 */
export function _createFragment(children: unknown[]): DocumentFragment {
  const frag = document.createDocumentFragment();
  if (isHydrating()) {
    hydration!.hydrateFragment(frag, children);
    return frag;
  }
  for (const child of children) {
    for (const node of resolveNodes(child)) placeNode(frag, node, null);
  }
  return frag;
}

/** Give a replaceable fragment a stable DOM parent, even when it is empty.
 * On hydration, enter the server's wrapper before rendering its children.
 * Ordinary single-node roots keep their original DOM shape. */
export function _fragmentRoot(render: () => Node): Node {
  const adopted = isHydrating() && hydration!.hydrateFragmentRoot(render);
  if (adopted) return adopted;
  const root = render();
  if (root.nodeType !== 11) return root;
  const wrapper = document.createElement('mkt-fragment');
  wrapper.setAttribute('style', 'display:contents');
  wrapper.appendChild(root);
  return wrapper;
}

function isEventPropKey(key: string): boolean {
  if (key.length < 3 || key.charCodeAt(0) !== 111 || key.charCodeAt(1) !== 110) return false;
  const c = key.charCodeAt(2);
  return c >= 65 && c <= 90;
}

/** The name to compare attributes by. The compiler spells them in the same way in `namesTakenBy`. */
function attributeName(key: string, svg: boolean): string {
  const name = Object.hasOwn(ATTRIBUTE_NAMES, key) ? ATTRIBUTE_NAMES[key]! : key;
  return svg ? _svgAttributeName(name) : name.toLowerCase();
}

type SpreadProps = Readonly<Record<string, unknown>> | null | undefined;

/**
 * Spread an object of props onto an element, with reactive support.
 *
 * Event handlers (onClick, onInput, ...) are swapped via remove/addEventListener
 * each time props change, so repeated spread updates don't accumulate listeners.
 * Non-handler props fall through to `_setProp`. The compiler passes `svg` for
 * SVG elements, whose attributes can have another name in JSX, and in `later` the
 * names of the attributes that come after the spread, which it must not set. The
 * template has those in `before`, which count again when the spread drops one.
 */
export function _spread(
  el: HTMLElement,
  accessor: () => SpreadProps,
  svg = false,
  later = '',
  before?: SpreadProps,
): void {
  _spreads(el, () => [accessor()], svg, later, before);
}

/**
 * Like `_spread`, for several objects. The last one that has an attribute sets
 * it, also when they change. The handlers and refs of all are used.
 */
export function _spreads(
  el: HTMLElement,
  accessor: () => readonly SpreadProps[],
  svg = false,
  later = '',
  before?: SpreadProps,
): void {
  // Track the last handler attached per event name and last value applied per
  // non-event prop so unchanged props skip DOM writes and dropped handlers and
  // attributes are removed cleanly.
  const attached: Map<string, EventListener>[] = [];
  const refs: unknown[] = [];
  const prevProps = new Map<string, { key: string; value: unknown }>();
  const laterNames = later ? later.split(' ') : [];
  let leftovers = hydration?.takeLeftovers(el);

  const apply = (): void => {
    const sources = accessor();
    let owners: Map<string, number> | undefined;
    if (leftovers || sources.length > 1) {
      owners = new Map();
      for (let i = 0; i < sources.length; i++) {
        for (const key in sources[i]) {
          if (!Object.prototype.hasOwnProperty.call(sources[i], key)) continue;
          const name = attributeName(key, svg);
          if (!laterNames.includes(name)) owners.set(name, i);
        }
      }
    }
    if (leftovers) {
      hydration!.applyLeftovers(el, leftovers, owners!.keys());
      leftovers = undefined;
    }
    for (const [name, { key }] of prevProps) {
      const props = sources[0];
      const isKept = owners ? owners.has(name) : props != null && Object.prototype.hasOwnProperty.call(props, key);
      if (isKept) continue;
      prevProps.delete(name);
      _setProp(el, svg ? _svgAttributeName(key) : key, undefined);
      // An empty class or style is still there.
      if (name === 'class' || name === 'style') el.removeAttribute(name);
      for (const fixed in before) {
        if (attributeName(fixed, svg) === name) _setProp(el, fixed, before[fixed]);
      }
    }

    for (let i = 0; i < sources.length; i++) {
      const props = sources[i];
      const handlers = attached[i] ??= new Map<string, EventListener>();
      const seenEvents = handlers.size > 0 ? new Set<string>() : null;

      for (const key in props) {
        if (!Object.prototype.hasOwnProperty.call(props, key)) continue;
        if (isEventPropKey(key)) {
          const value = props[key];
          const eventName = key.slice(2).toLowerCase();
          seenEvents?.add(eventName);
          const prev = handlers.get(eventName);
          if (prev === value) continue;
          if (prev) el.removeEventListener(eventName, prev);
          if (typeof value === 'function') {
            el.addEventListener(eventName, value as EventListener);
            handlers.set(eventName, value as EventListener);
          } else {
            handlers.delete(eventName);
          }
        } else if (key === 'ref') {
          const value = props[key];
          if (Object.is(refs[i], value)) continue;
          refs[i] = value;
          _setProp(el, key, value);
        } else {
          const name = attributeName(key, svg);
          if (laterNames.includes(name) || (owners && owners.get(name) !== i)) continue;
          const value = props[key];
          const entry = prevProps.get(name);
          const prev = entry?.value;
          if (entry && Object.is(prev, value)) continue;
          prevProps.set(name, { key, value });
          // An object only sets its own declarations, and would keep those of
          // the style that it replaces.
          if (name === 'style' && value && typeof value === 'object' && (!prev || typeof prev !== 'object')) {
            _setStyle(el, null);
          }
          _setProp(el, svg ? _svgAttributeName(key) : key, value);
        }
      }

      // Any handler registered last run but omitted this run must be removed.
      if (seenEvents) {
        for (const [eventName, handler] of handlers) {
          if (!seenEvents.has(eventName)) {
            el.removeEventListener(eventName, handler);
            handlers.delete(eventName);
          }
        }
      }
    }
  };

  renderEffect(() => {
    if (__DEV__) {
      // Listener swapping is paired (remove-prev + add-next) inside the
      // same renderEffect run, and the orphan sweep above removes any
      // handler that drops out of `props`. Suppressed from leak counting
      // because the runtime guarantees the matching teardown.
      suppressLeakTracking(apply);
    } else {
      apply();
    }
  });
}
