import { onCleanup } from '@mikata/runtime';
import { onScrollLock } from '../../utils/on-scroll-lock';
import { getFocusableElements } from '../../utils/on-focus-trap';

interface Dialog {
  root: HTMLElement;
  panel: HTMLElement;
  escape?: () => void;
  trigger: HTMLElement | null;
}

const stack: Dialog[] = [];
const masked = new Set<Element>();
let observer: MutationObserver | undefined;

function syncBackground() {
  const active = stack.at(-1);
  for (const el of masked) {
    if (!active || el === active.root || el.parentNode !== document.body) {
      el.removeAttribute('inert');
      masked.delete(el);
    }
  }
  if (!active) return;
  for (const el of document.body.children) {
    if (el === active.root || el.hasAttribute('inert') || el.classList.contains('mkt-toast-container')) continue;
    el.setAttribute('inert', '');
    masked.add(el);
  }
}

function handleKey(event: KeyboardEvent) {
  const top = stack.at(-1);
  if (!top || event.defaultPrevented || event.isComposing) return;
  if (event.key === 'Escape' && top.escape) {
    event.preventDefault();
    top.escape();
  }
  if (event.key !== 'Tab') return;
  const items = getFocusableElements(top.panel);
  const index = items.findIndex(item => item === document.activeElement);
  if (index === -1 || (event.shiftKey ? index === 0 : index === items.length - 1)) {
    event.preventDefault();
    (items[event.shiftKey ? items.length - 1 : 0] ?? top.panel).focus();
  }
}

/**
 * Push a dialog: locks scroll, makes the background inert, and moves focus into
 * `panel`. Undone via `onCleanup` in the current scope. Dialog portals are
 * siblings, so only the topmost one handles keys or restores focus; the
 * returned function reports whether this dialog is topmost.
 */
export function pushDialog(root: HTMLElement, panel: HTMLElement, escape?: () => void) {
  const entry: Dialog = { root, panel, escape, trigger: document.activeElement as HTMLElement | null };
  if (!stack.length) {
    document.addEventListener('keydown', handleKey);
    observer = new MutationObserver(syncBackground);
    observer.observe(document.body, { childList: true });
  }
  stack.push(entry);
  panel.tabIndex = -1;
  syncBackground();
  onScrollLock();
  const items = getFocusableElements(panel);
  (items.find(item => item.hasAttribute('autofocus')) ?? items[0] ?? panel).focus({ preventScroll: true });

  const isTop = () => stack.at(-1) === entry;
  onCleanup(() => {
    const restore = isTop();
    const index = stack.indexOf(entry);
    const child = stack[index + 1];
    if (child && root.contains(child.trigger)) child.trigger = entry.trigger;
    stack.splice(index, 1);
    root.remove();
    if (!stack.length) {
      observer?.disconnect();
      observer = undefined;
      document.removeEventListener('keydown', handleKey);
    }
    syncBackground();
    if (!restore) return;
    const parent = stack.at(-1);
    const target = entry.trigger?.isConnected && (!parent || parent.panel.contains(entry.trigger))
      ? entry.trigger : parent?.panel;
    target?.focus({ preventScroll: true });
  });
  return isTop;
}
