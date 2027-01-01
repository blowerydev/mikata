/**
 * Low-level DOM helpers used by the compiled JSX output.
 * These are the runtime functions that the compiler emits calls to.
 */

import { _isStaticEffect, renderEffect, suppressLeakTracking } from '@mikata/reactivity';
import {
  adoptNext,
  buildDetached,
  claimText,
  currentFrameParent,
  enterChildren,
  getAdoptedNodes,
  insertAtCursor,
  isDetachedRoot,
  isForeign,
  isHydrating,
  lastStaticChild,
  mayDiffer,
  moveNode,
  noteForeign,
  noteSlot,
  peekNext,
  placeDetached,
  placeListMarker,
  placeUnclaimed,
  popFrame,
  pushFrame,
  pushRange,
  removeServerNode,
  replaceServerNode,
  setAdoptedNodes,
  withinList,
  withoutHydration,
} from './adopt';
import { isSSR } from './env';
import { currentNode, followNodes, parentOfMarker, placeNode, removeNode, setContent } from './replaced-nodes';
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

/** Specialized compiler helper for plain HTML attributes (`data-*`, `aria-*`). */
export function _setAttr(el: HTMLElement, key: string, value: unknown): void {
  if (value == null || value === false) {
    el.removeAttribute(key);
  } else {
    el.setAttribute(key, value === true ? '' : String(value));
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
  let el: T;
  /** The class the server gave the root of what may be another component. */
  let serverClass: string | undefined;
  if (isHydrating()) {
    const name = tag.toLowerCase();
    // Another tag in a slot or children is for a sibling, or for nobody.
    const adopted = adoptNext(name, mayDiffer() ? (node) => (node as Element).localName === name : undefined);
    if (
      adopted &&
      adopted.nodeType === 1 &&
      (adopted as Element).tagName.toUpperCase() === tag.toUpperCase()
    ) {
      el = adopted as unknown as T;
      if (rebuilders && mayDiffer()) serverClass = firstClass(el);
    } else {
      if (adopted && rebuilders) {
        throw new HydrationMismatch(
          __DEV__ ? `expected <${tag}>, but the server rendered ${describeAdoptedNode(adopted)}` : '',
        );
      }
      if (__DEV__ && adopted) {
        throw new Error(
          `[mikata] adoptElement("${tag}") mismatch: hydration cursor ` +
            `pointed at ${describeAdoptedNode(adopted)}, but this component ` +
            `expected <${tag}>. This usually means a component factory was ` +
            `invoked outside its JSX slot (e.g. \`const x = Button(props)\` ` +
            `at module/function top level instead of \`<Button />\` or ` +
            `\`{() => Button(props)}\` inside JSX), so the wrong SSR node ` +
            `was consumed and every later adopt is desynced. Less commonly, ` +
            `the client tree genuinely diverged from the server output at ` +
            `this slot.`,
        );
      }
      el = document.createElement(tag) as unknown as T;
    }
  } else {
    el = document.createElement(tag) as unknown as T;
  }

  // Auto-attach a new element to the enclosing `adoptElement` setup's one.
  // Adopted nodes are already in place, possibly inside a plain element
  // between the two, so they must not move.
  const parent = currentSetupParent();
  if (parent && !el.parentNode) {
    // The server may have nodes for what comes after a new element.
    if (currentFrameParent() === parent) insertAtCursor(el);
    else parent.appendChild(el);
  }

  if (setup) {
    pushFrame(el, 0);
    setupStack.push(el);
    try {
      setup(el);
    } finally {
      setupStack.pop();
      popFrame();
    }
  }
  if (serverClass !== undefined && firstClass(el) !== serverClass) {
    throw new HydrationMismatch(
      __DEV__ ? `the server rendered <${tag}> with class "${serverClass}", not "${firstClass(el)}"` : '',
    );
  }
  return el;
}

/** By convention the name of the component whose root `el` is, as in `mkt-card`. */
function firstClass(el: HTMLElement): string {
  return el.className.trim().split(/\s/, 1)[0]!;
}

/** Thrown when a component adopted elements that the server rendered for another one. */
class HydrationMismatch extends Error {}

/** How many components that can be created again are being created. */
let rebuilders = 0;

/**
 * Run `create`, which creates a component. Its root may adopt that of another
 * component with the same tag, if the server rendered that in this slot. When
 * this shows, `create` runs again, without the server's elements.
 */
export function rebuildOnMismatch<T>(create: () => T, name: string): T {
  if (!mayDiffer()) return create();
  rebuilders++;
  try {
    return create();
  } catch (err) {
    if (!(err instanceof HydrationMismatch)) throw err;
    if (__DEV__) {
      console.warn(
        `[mikata] <${name}> does not match the server's HTML, so it is rendered again: ${err.message}. ` +
        `Either the data differs between the server and the client, or a component was called ` +
        `outside its place in JSX (\`const x = Button(props)\` instead of \`<Button />\`).`,
      );
    }
  } finally {
    rebuilders--;
  }
  setupStack.push(null);
  try {
    return withoutHydration(create);
  } finally {
    setupStack.pop();
  }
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
  setupStack.push(null);
  try {
    return buildDetached(build);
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
  if (!isHydrating() || typeof value === 'function') return value;
  if (Array.isArray(value)) return value.map(_placed);
  if (typeof value === 'string' || typeof value === 'number') {
    return claimText(String(value)) ?? value;
  }
  for (const node of placeAll(value)) placeUnclaimed(node);
  return value;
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
      value = hydrating ? withinList(CHILD_MARKER, () => _placed(read())) : read();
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
    for (const node of nodes) removeNode(node);
    // Emptied, it no longer counts as a holder of those nodes.
    nodes.length = 0;
    nodes = followNodes(unpackFragments(all));
    const parent = parentOfMarker(marker);
    for (const node of [...nodes]) placeNode(parent, node, marker);
  });
  // A function may be a render prop.
  if (_isStaticEffect(dispose) || typeof value === 'function') return value;

  marker = document.createComment(CHILD_MARKER);
  setContent(marker, () => nodes);
  if (hydrating) {
    const placed = placeAll(value);
    nodes = followNodes(unpackFragments(placed, true));
    for (const node of nodes) if (!node.parentNode) insertAtCursor(node);
    placeListMarker(marker);
    setAdoptedNodes(marker, [...placed, marker]);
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
  if (isHydrating()) return unpackFragments(nodes, true).flatMap(getAdoptedNodes);
  return nodes.flatMap((node) => (node.nodeType === 11 ? [...node.childNodes] : node));
}

/** Place detached nodes at the cursor. Returns the nodes `value` stands for. */
export function placeAll(value: unknown): Node[] {
  return resolveNodes(value).flatMap((node) => (isDetachedRoot(node) ? placeDetached(node) : node));
}

/**
 * For components, while hydrating: make the children that `read` returns the
 * only ones in `parent` between what its `adoptElement` setup created before
 * them and the `following` elements that it always creates after them.
 */
export function _hydrateChildren(parent: Node, read: () => unknown, following = 0): void {
  const { before, end } = enterChildren(parent, following);
  try {
    settle(parent, placeAll(read()), before, end);
  } finally {
    popFrame();
  }
}

// Short human-readable description of whatever the cursor landed on.
// Used only by the dev-mode adoptElement mismatch error — the id/class
// hints help locate the offending SSR node in the rendered HTML.
function describeAdoptedNode(node: Node): string {
  if (node.nodeType === 3) return 'a text node';
  if (node.nodeType === 8) return 'a comment node';
  if (node.nodeType !== 1) return `a node (type ${node.nodeType})`;
  const el = node as Element;
  const tag = el.tagName?.toLowerCase() ?? 'unknown';
  const id = el.id ? `#${el.id}` : '';
  const cls =
    typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).join('.')
      : '';
  return `<${tag}${id}${cls}>`;
}

/** Compiler helper for `ref`. Notes what it adds to `el`, which hydration has to leave alone. */
export function _ref<T extends Element>(el: T, ref: (el: T) => void): void {
  if (!isHydrating()) {
    ref(el);
    return;
  }
  const before = new Set<Node>(el.childNodes);
  ref(el);
  for (const child of el.childNodes) if (!before.has(child)) noteForeign(child);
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
    (el as any)[key] = value;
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
  } else if (typeof value === 'boolean') {
    if (value) {
      el.setAttribute(key, '');
    } else {
      el.removeAttribute(key);
    }
  } else if (value == null) {
    el.removeAttribute(key);
  } else if (key === 'xlink:href') {
    // Browsers ignore it without its namespace.
    el.setAttributeNS('http://www.w3.org/1999/xlink', key, String(value));
  } else {
    el.setAttribute(key, String(value));
  }
}

/**
 * Comment the server leaves for a slot that rendered nothing. Compiled code
 * finds slots by position, so an empty one still has to occupy a node.
 */
const EMPTY_SLOT = 'slot';

/** Whether nothing of `node` ends up in the HTML. */
function isEmpty(node: Node): boolean {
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
 * Take a dynamic slot's nodes out of the `<mkt-slot>` the server put around them.
 * Only hydration needs it: compiled code finds slots by position, so the server
 * keeps one node for each. Left in the page, it would get between an element and
 * the children that CSS (`ul > li`) or the browser (`<picture>`) looks for.
 */
function leaveSlot(parent: Element, slot: Element): void {
  while (slot.firstChild) moveNode(parent, slot.firstChild, slot);
  parent.removeChild(slot);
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
  const slot = document.createElement('mkt-slot') as HTMLElement & { _position?: boolean };
  slot._position = true;
  for (const node of nodes) placeNode(slot, node, null);
  return slot;
}

export function createSlot(nodes: Node[]): HTMLElement {
  const slot = document.createElement('mkt-slot');
  slot.setAttribute('style', 'display:contents');
  for (const node of nodes) placeNode(slot, node, null);
  return slot;
}

/**
 * Whether the server has nothing for the slot at `marker`. A template's own
 * comment is only there while hydrating if the server did not have its root.
 */
function isEmptySlot(marker: Node | undefined): boolean {
  if (marker?.nodeType !== 8) return false;
  const { data } = marker as Comment;
  return data === EMPTY_SLOT || data === '';
}

/** What the server rendered for a slot: the nodes between two siblings in `parent`. */
interface ServerSlot { before: Node | null; end: Node | null }

/**
 * Find the server's nodes for the slot at `marker` in `parent`, and move the
 * cursor there. A slot is one node, `marker`, unless it is the last one: then
 * everything from there on is its own. Without a marker that is all of `parent`
 * but the children of its template.
 */
function enterSlot(parent: Node, marker: Node | null | undefined, isLast: boolean): ServerSlot {
  // The marker is null if the server has fewer nodes than the template.
  const before = marker === undefined ? lastStaticChild(parent) : (marker ?? parent).previousSibling;
  const slot: ServerSlot = marker === null
    ? { before: parent.lastChild, end: null }
    : { before, end: isLast ? null : marker?.nextSibling ?? null };
  if (isMktSlot(marker)) pushFrame(marker!, 0, true);
  else pushRange(parent, slot.before ? slot.before.nextSibling : parent.firstChild, slot.end);
  return slot;
}

/**
 * `nodes` with the children of its fragments, which empty themselves when they
 * are inserted. The children of an `adopted` one are in the page already.
 */
export function unpackFragments(nodes: Node[], adopted = false): Node[] {
  if (nodes.every((node) => node.nodeType !== 11)) return nodes;
  return nodes.flatMap((node) => {
    if (node.nodeType !== 11) return node;
    return adopted ? getAdoptedNodes(node) : [...node.childNodes];
  });
}

/** Add the nodes in the page that `node` stands for to `all`, with the rows of the lists in it. */
function addAdopted(node: Node, all: Node[]): void {
  for (const child of getAdoptedNodes(node)) {
    if (child !== node) addAdopted(child, all);
    else if (node.nodeType === 11 && node.firstChild) all.push(...node.childNodes);
    else all.push(node);
  }
}

/**
 * While hydrating: make `nodes`, all that a slot or branch rendered, the only
 * nodes of `host` between `before` and `end`. Most are there already. What the
 * server rendered besides them is removed, and what it did not is put in place.
 * The browser parses adjacent text as one node, so that is split.
 */
export function settle(host: Node, nodes: Node[], before: Node | null, end: Node | null): void {
  const all: Node[] = [];
  for (const node of nodes) addAdopted(node, all);
  // `host` is the root of a branch in here, which has settled it. Or nobody
  // registered the nodes a fragment had, and they may be in the page.
  if (all.some((node) => node === host || node.nodeType === 11)) return;

  let next = before ? before.nextSibling : host.firstChild;
  let i = 0;
  while (next !== end && next === all[i]) {
    next = next!.nextSibling;
    i++;
  }
  if (next === end && i === all.length) return;

  const own = new Set(all);
  /** Go to the next node that is in `nodes`, or to text of the server if `keepText`. */
  const drop = (keepText: boolean): void => {
    while (next && next !== end && !own.has(next)) {
      const node = next;
      if (!isForeign(node)) {
        if (keepText && node.nodeType === 3) return;
        next = node.nextSibling;
        removeServerNode(node);
      } else {
        next = node.nextSibling;
      }
    }
  };
  for (; i < all.length; i++) {
    const node = all[i]!;
    if (node.parentNode === host) {
      drop(false);
      if (next === node) next = node.nextSibling;
      else host.insertBefore(node, next);
      continue;
    }
    const data = node.nodeType === 3 ? (node as Text).data : '';
    if (data) drop(true);
    if (data && next && next !== end && next.nodeType === 3 && !own.has(next)) {
      // Text that differs from the server's takes the place of all of it.
      const copy = next as Text;
      const rest = copy.data.length > data.length && copy.data.startsWith(data);
      next = rest ? copy.splitText(data.length) : copy.nextSibling;
      replaceServerNode(node, copy);
    } else {
      host.insertBefore(node, next);
      noteSlot(node);
    }
  }
  drop(false);
}

const NO_SIBLINGS: ServerSlot = { before: null, end: null };

/** The server's text for a slot, if that is all there is. */
function onlyText(host: Node, { before, end }: ServerSlot): Text | null {
  const node = before ? before.nextSibling : host.firstChild;
  return node && node !== end && node.nodeType === 3 && node.nextSibling === end ? (node as Text) : null;
}

/**
 * Server only: when the marker of an empty list fills a slot the template
 * reserved one node for, hold it, so that it gets a `<mkt-slot>` once the list
 * has rows (see `growOnServer`). `nodes` are unpacked.
 */
function reserveSlot(marker: Node | undefined, nodes: Node[]): void {
  if (isSSR() && marker?.nextSibling && nodes.length === 1) followNodes(nodes);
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
    let currentNodes: Node[] = [];
    let firstRun = true;
    // After hydration, `marker` (the compiler-passed anchor node) is often
    // the SSR content we're about to replace, not a stable comment. Once
    // we remove `currentNodes` on the next update, insertBefore(..., marker)
    // would throw because marker is no longer in `parent`. Compute a
    // post-hydration anchor (the first sibling after our content) and use
    // it from the second run onward.
    let effectiveMarker = marker;
    /** The slot was hydrated without a marker, so each run looks for the anchor. */
    let needsAnchor = false;
    // On the server, several nodes at a slot with siblings go in a
    // `<mkt-slot>`. Without it the HTML has N nodes where the template
    // reserved 1, so the client's index-based navigation
    // (`.firstChild.nextSibling×K`) walks onto the wrong node for every
    // static sibling that follows. Set on the client only while hydrating.
    let slot: HTMLElement | null = null;
    /** Where the server's nodes are, while hydrating. */
    let server: ServerSlot;

    renderEffect(() => {
      const hydrate = firstRun && isHydrating();

      if (hydrate && isEmptySlot(marker)) {
        // Nothing to adopt. Usually the client renders nothing here either;
        // if it does render something, build it fresh.
        firstRun = false;
        const nodes = resolveNodes(withoutHydration(read));
        currentNodes = followNodes(unpackFragments(nodes));
        for (const node of nodes) placeNode(parent, node, marker!);
        return;
      }

      if (hydrate) {
        // SSR may have already wrapped this slot. When the marker we
        // navigated to is a `<mkt-slot>`, enter it so adoption pops
        // the wrapped children in order.
        // Otherwise scope the cursor to the slot's part of `parent`, so
        // that `cloneNode()` calls inside the accessor adopt from there.
        if (isMktSlot(marker)) slot = marker as HTMLElement;
        server = enterSlot(parent, marker, isLast);
      }

      try {
        const value = read();

        if (hydrate) {
          // Primitive text fast path during hydration: adopt the server text
          // node in place without allocating and discarding a detached Text.
          if ((typeof value === 'string' && value) || typeof value === 'number') {
            const existing = onlyText(slot ?? parent, slot ? NO_SIBLINGS : server!);
            const text = String(value);
            if (existing) {
              if (existing.data !== text) existing.data = text;
              currentNodes = [existing];
              effectiveMarker = slot ? undefined : existing.nextSibling ?? undefined;
              needsAnchor = !slot && marker !== undefined;
              return;
            }
          }

          const newNodes = placeAll(value);
          const unpacked = unpackFragments(newNodes, true);
          // A fragment is still here if nobody registered the nodes it had, so
          // those may be in the page.
          if (unpacked.every((node) => node.nodeType !== 11 && isEmpty(node))) {
            // Go on like after a client render, also if the server had something.
            const anchor = marker === undefined ? [] : [document.createComment('')];
            settle(parent, [...unpacked, ...anchor], server!.before, server!.end);
            [marker] = anchor;
            effectiveMarker = marker;
            slot = null;
            currentNodes = unpacked;
            return;
          }
          // The slot we entered is the root of a branch, which may swap it.
          if (slot && (slot.parentNode !== parent || unpacked.includes(slot))) slot = null;
          const host = slot ?? parent;
          const { before, end } = slot ? NO_SIBLINGS : server!;
          if (newNodes.length === 1 && newNodes[0].nodeType === 3 && !newNodes[0].parentNode) {
            const existing = onlyText(host, { before, end });
            if (existing) {
              existing.data = (newNodes[0] as Text).data;
              newNodes[0] = existing;
            }
          }
          settle(host, newNodes, before, end);
          currentNodes = followNodes(
            unpackFragments(newNodes, true),
          );
          if (!slot) {
            needsAnchor = marker !== undefined;
            effectiveMarker = currentNodes[currentNodes.length - 1]?.nextSibling ?? undefined;
          }
          return;
        }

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

        // Non-hydrating path.

        // Once the server has a slot, all updates happen inside it.
        if (slot) {
          while (slot.firstChild) slot.removeChild(slot.firstChild);
          for (const node of newNodes) placeNode(slot, node, null);
          currentNodes = newNodes;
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
        if (needsAnchor) {
          const last = currentNodes[currentNodes.length - 1];
          if (last?.parentNode === parent) {
            effectiveMarker = last.nextSibling ?? undefined;
            if (unpacked.length === 0) {
              needsAnchor = false;
              effectiveMarker = parent.insertBefore(document.createComment(''), last.nextSibling);
            }
          }
        }

        // Clear the previous render's nodes before deciding the next
        // placement. Doing this before the wrapper branch keeps the
        // parent's child list in a known state — important because the
        // eventual `insertBefore(slot, anchor)` below needs `anchor` to
        // still be a valid sibling.
        for (const node of currentNodes) {
          if (node.parentNode === parent) removeNode(node);
        }
        // Emptied, it no longer counts as a holder of those nodes.
        currentNodes.length = 0;

        const anchor =
          effectiveMarker && effectiveMarker.parentNode === parent
            ? effectiveMarker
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
          currentNodes = newNodes;
          effectiveMarker = undefined;
          return;
        }

        currentNodes = unpacked;
        // On the server a held marker gets a slot, which a list that is not a
        // branch's root only needs when something follows it.
        if (!isSSR() || unpacked === newNodes) followNodes(unpacked);
        else reserveSlot(marker, unpacked);
        // Placing a node may replace it.
        for (const node of [...newNodes]) placeNode(parent, node, anchor);
      } finally {
        if (hydrate) {
          popFrame();
          if (slot) {
            effectiveMarker = slot.nextSibling ?? undefined;
            needsAnchor = true;
            leaveSlot(parent, slot);
            slot = null;
          }
        }
        firstRun = false;
      }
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
 * right server slot).
 */
export function _insertNode(
  parent: HTMLElement,
  render: () => unknown,
  marker?: Node,
  isLast = marker === undefined,
): void {
  if (isHydrating()) {
    if (isEmptySlot(marker)) {
      const nodes = resolveNodes(withoutHydration(render));
      for (const node of nodes) placeNode(parent, node, marker!);
      return;
    }
    let slot = isMktSlot(marker) ? (marker as HTMLElement) : null;
    const server = enterSlot(parent, marker, isLast);
    try {
      const nodes = placeAll(render());
      // It may be the root of a branch in the component, which may swap it.
      if (slot && (slot.parentNode !== parent || unpackFragments(nodes, true).includes(slot))) slot = null;
      const { before, end } = slot ? NO_SIBLINGS : server;
      settle(slot ?? parent, nodes, before, end);
    } finally {
      popFrame();
    }
    // Only the server needs it.
    if (slot) leaveSlot(parent, slot);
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
function resolveNodes(value: unknown): Node[] {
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
  const hydrating = isHydrating();
  const adopted: Node[] = [];
  for (const child of children) {
    const nodes = resolveNodes(child);
    for (const node of nodes) {
      if (hydrating) adopted.push(...getAdoptedNodes(node));
      // During hydration the children were adopted in place — they are
      // already parented in the real DOM. Appending them here would detach
      // them, so leave them where they are; callers on the hydration path
      // (renderBranch in control-flow, _insert's hydrate branch) never
      // insert the returned fragment.
      if (hydrating && node.parentNode) continue;
      placeNode(frag, node, null);
    }
  }
  if (hydrating) setAdoptedNodes(frag, adopted);
  return frag;
}

/** Give a replaceable fragment a stable DOM parent, even when it is empty.
 * On hydration, enter the server's wrapper before rendering its children.
 * Ordinary single-node roots keep their original DOM shape. */
export function _fragmentRoot(render: () => Node): Node {
  const next = peekNext();
  if (next?.nodeType === 1 && (next as Element).localName === 'mkt-fragment') {
    adoptNext();
    pushFrame(next, 0, true);
    try {
      settle(next, [render()], null, null);
    } finally {
      popFrame();
    }
    return next;
  }
  const root = render();
  if (root.nodeType !== 11) return root;
  const wrapper = document.createElement('mkt-fragment');
  wrapper.setAttribute('style', 'display:contents');
  wrapper.appendChild(root);
  return wrapper;
}

/** Set each attribute, or remove it if there is only a name. */
export function applyAttributes(el: Element, changes: Map<string, Attr | null>): void {
  for (const [name, attribute] of changes) {
    if (attribute) el.setAttributeNS(attribute.namespaceURI, name, attribute.value);
    else el.removeAttribute(name);
  }
}

/** Changes to the attributes of elements that hydration adopted, for `_spread`. */
const leftToSpread = new WeakMap<Element, Map<string, Attr | null>>();

/** Let `_spread` make those `changes` to `el` that are not up to its props. */
export function leaveToSpread(el: Element, changes: Map<string, Attr | null>): void {
  leftToSpread.set(el, changes);
}

function isEventPropKey(key: string): boolean {
  if (key.length < 3 || key.charCodeAt(0) !== 111 || key.charCodeAt(1) !== 110) return false;
  const c = key.charCodeAt(2);
  return c >= 65 && c <= 90;
}

/**
 * Spread an object of props onto an element, with reactive support.
 *
 * Event handlers (onClick, onInput, ...) are swapped via remove/addEventListener
 * each time props change, so repeated spread updates don't accumulate listeners.
 * Non-handler props fall through to `_setProp`. The compiler passes `svg` for
 * SVG elements, whose attributes can have another name in JSX.
 */
export function _spread(
  el: HTMLElement,
  accessor: () => Readonly<Record<string, unknown>>,
  svg = false,
): void {
  // Track the last handler attached per event name and last value applied per
  // non-event prop so unchanged props skip DOM writes and dropped handlers are
  // removed cleanly.
  const attached = new Map<string, EventListener>();
  const prevProps = new Map<string, unknown>();
  let leftovers = leftToSpread.get(el);
  leftToSpread.delete(el);

  const apply = (): void => {
    const props = accessor();
    if (leftovers) {
      for (const key in props) leftovers.delete(key === 'className' ? 'class' : svg ? _svgAttributeName(key) : key.toLowerCase());
      applyAttributes(el, leftovers);
      leftovers = undefined;
    }
    const seenEvents = attached.size > 0 ? new Set<string>() : null;

    for (const key in props) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) continue;
      const value = props[key];
      if (isEventPropKey(key)) {
        const eventName = key.slice(2).toLowerCase();
        seenEvents?.add(eventName);
        const prev = attached.get(eventName);
        if (prev === value) continue;
        if (prev) el.removeEventListener(eventName, prev);
        if (typeof value === 'function') {
          el.addEventListener(eventName, value as EventListener);
          attached.set(eventName, value as EventListener);
        } else {
          attached.delete(eventName);
        }
      } else {
        if (prevProps.has(key) && Object.is(prevProps.get(key), value)) continue;
        prevProps.set(key, value);
        _setProp(el, svg ? _svgAttributeName(key) : key, value);
      }
    }

    // Any handler registered last run but omitted this run must be removed.
    if (seenEvents) {
      for (const [eventName, handler] of attached) {
        if (!seenEvents.has(eventName)) {
          el.removeEventListener(eventName, handler);
          attached.delete(eventName);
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
