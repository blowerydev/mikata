/** In development: reports that the client rendered something else than the server. */

import { isForeign, isRepaired } from './adopt';

/** What one sees of an element, without the comments and wrappers that differ. */
interface Outline { label: string; tag: string; children: (Outline | string)[] }

const MAX_REPORTED = 5;
const SKIPPED = /^(?:script|template|style)$/;

/** What is in `parent`. Nodes that code added itself do not count. */
export function outline(parent: Node, children: Outline['children'] = []): Outline['children'] {
  for (let node = parent.firstChild; node; node = node.nextSibling) {
    if (node.nodeType === 3) {
      const text = (node as Text).data.replace(/\s+/g, ' ');
      const last = children.length - 1;
      if (typeof children[last] === 'string') children[last] += text;
      else children.push(text);
    } else if (node.nodeType === 1 && !isForeign(node)) {
      const element = node as Element;
      const tag = element.localName;
      if (tag === 'mkt-slot') outline(element, children);
      else if (!SKIPPED.test(tag)) children.push({ tag, label: labelOf(element, tag), children: outline(element) });
    }
  }
  return children;
}

function labelOf({ id, className }: Element, tag: string): string {
  const name = typeof className === 'string' ? className.trim().split(/\s+/)[0] : '';
  return `<${tag}${id ? `#${id}` : name ? `.${name}` : ''}>`;
}

const isSame = (a: Outline | string, b: Outline | string): boolean =>
  typeof a === 'string' || typeof b === 'string'
    ? typeof a === typeof b && (a as string).trim() === (b as string).trim()
    : a.tag === b.tag;

const isVisible = (child: Outline | string): boolean => typeof child !== 'string' || child.trim() !== '';

function list(children: Outline['children']): string {
  const shown = children.slice(0, 3).map((child) => {
    if (typeof child !== 'string') return child.label;
    const text = child.trim();
    return JSON.stringify(text.length > 40 ? `${text.slice(0, 40)}...` : text);
  });
  if (children.length > 3) shown.push(`${children.length - 3} more`);
  return shown.join(', ') || 'nothing';
}

/** Add a line to `found` for each element in which `server` and `client` differ. */
function compare(server: Outline['children'], client: Outline['children'], where: string, found: string[]): void {
  const from = server.filter(isVisible);
  const to = client.filter(isVisible);
  const shorter = Math.min(from.length, to.length);
  let start = 0;
  while (start < shorter && isSame(from[start]!, to[start]!)) start++;
  let end = 0;
  while (end < shorter - start && isSame(from[from.length - 1 - end]!, to[to.length - 1 - end]!)) end++;
  const missing = from.slice(start, from.length - end);
  const added = to.slice(start, to.length - end);
  // Compiled code sets text without telling. Elements that differ may be fine if
  // nothing was repaired: the fallback of a `Suspense`, or what a `ref` does.
  const isText = missing.length === 1 && added.length === 1 && typeof missing[0] === 'string' && typeof added[0] === 'string';
  if (missing.length + added.length > 0 && (isText || isRepaired())) {
    found.push(
      `${where}: the server rendered ${list(missing)}, and the client ${list(added)}`,
    );
  }
  const visit = (a: Outline | string, b: Outline | string): void => {
    if (typeof a !== 'string' && typeof b !== 'string') compare(a.children, b.children, `in ${b.label}`, found);
  };
  for (let i = 0; i < start; i++) visit(from[i]!, to[i]!);
  for (let i = end; i > 0; i--) visit(from[from.length - i]!, to[to.length - i]!);
}

/**
 * Warn if the page now says something else than `server`, what it was before
 * hydration. Not for each repair: JSX that is kept in a variable is built again
 * too, and that changes nothing. Attributes may be up to the browser.
 */
export function reportMismatch(server: Outline['children'], container: Node): void {
  const found: string[] = [];
  compare(server, outline(container), 'at the root', found);
  if (found.length === 0) return;
  const more = found.length - MAX_REPORTED;
  console.warn(
    `[mikata] The server's HTML differs from what the client rendered, so it was repaired:\n` +
    found.slice(0, MAX_REPORTED).map((line) => `  - ${line}\n`).join('') +
    (more > 0 ? `  - and ${more} more\n` : '') +
    `Often the data, the time or a check for the browser is not the same in both.`,
  );
}
