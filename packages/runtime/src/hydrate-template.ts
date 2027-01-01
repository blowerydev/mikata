/**
 * Hydration of compiled JSX: finds the server's element for a template, and
 * checks that it was rendered from it. Installed by `hydrate()`.
 */

import { adoptNext, mayDiffer, setStaticChildren } from './adopt';
import { applyAttributes, leaveToSpread } from './hydrate-dom';
import type { Template } from './template';

/** What `adoptTemplate` made from a template. It runs for every row of a list, so this is kept. */
export interface TemplateCheck {
  tag: string;
  skeleton: Skeleton;
  childCount: number;
  accepts: (node: Node) => boolean;
}

function createCheck({ root, dynamic }: Template): TemplateCheck {
  const skeleton = toSkeleton(root, dynamic);
  return {
    tag: skeleton.tag,
    skeleton,
    childCount: root.childNodes.length,
    accepts: (node) => {
      differing.length = 0;
      return isCopyOf(skeleton, node);
    },
  };
}

/** The server's element for `template`, or a new one if it has none. */
export function adoptTemplate(template: Template): Node {
  const { tag, skeleton, childCount, accepts } = template.check ??= createCheck(template);
  const adopted = adoptNext(tag, accepts);
  if (adopted && differing.length) matchAttributes(skeleton);
  const node = adopted ?? template.clone();
  if (childCount) setStaticChildren(node, childCount);
  return node;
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
  /** The element itself, if nothing in it is ever set: no slots, and no attributes. */
  constant: Element | null;
}

/** `dynamic` is what `_template` got. `position` counts the elements. */
function toSkeleton(root: Node, dynamic: Record<number, string>): Skeleton {
  let position = 0;
  const visit = (element: Element): Skeleton => {
    // The user may have opened or closed a `<details>` already.
    const set = dynamic[position++];
    const names = new Set(['open', ...(set?.split(' ') ?? [])]);
    // The DOM of the server has no `attributes`.
    const fixed = [...(element.attributes ?? [])].filter(({ name }) => !names.has(name.toLowerCase()));
    for (const { name } of fixed) names.add(name.toLowerCase());
    // The server writes the value of a `<select>` on its options.
    if (element.localName === 'option') names.add('selected');
    const children: Skeleton['children'] = [];
    for (let child = element.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 1) children.push(visit(child as Element));
      else children.push(child.nodeType === 3 ? (child as Text).data : null);
    }
    const isConstant = !set && children.every((child, i) =>
      child !== null && (typeof child === 'string' ? child !== ' ' || i > 0 : child.constant !== null));
    return {
      tag: element.localName, children, fixed, names, hasSpread: names.has('*'),
      constant: isConstant ? element : null,
    };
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
  const { tag, children, constant } = skeleton;
  // One call for the browser to compare it all. If it differs, find out how.
  if (constant && constant.isEqualNode(node)) return true;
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
