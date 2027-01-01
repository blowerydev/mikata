import { getCurrentScope, onCleanup } from '@mikata/reactivity';
import { onMount } from '@mikata/runtime';

/**
 * Color scheme of the first themed element in the document, or 'light' if
 * there is none.
 */
export function getColorScheme(): 'light' | 'dark' {
  const themed = document.querySelector('[data-mkt-color-scheme]');
  return (themed?.getAttribute('data-mkt-color-scheme') as 'light' | 'dark') ?? 'light';
}

/**
 * Copy the CSS custom properties, color scheme, and writing direction of the
 * first ThemeProvider in the document onto a portal element that renders
 * outside the ThemeProvider tree (e.g. Modal, Toast, Drawer, Affix). When
 * called inside a reactive scope, observes the source element so live scheme
 * and direction switches propagate to mounted portals.
 */
export function applyThemeToPortal(el: HTMLElement): void {
  el.setAttribute('data-mkt-theme', 'portal');
  if (copyTheme(el) || !getCurrentScope()) return;
  // On the first render the ThemeProvider around the portal is not in the
  // document yet.
  onMount(() => { copyTheme(el); });
}

/** Returns false if the document has no themed element. */
function copyTheme(el: HTMLElement): boolean {
  const candidates = [
    ...document.querySelectorAll<HTMLElement>('[data-mkt-theme=""]'),
    ...document.querySelectorAll<HTMLElement>('[data-mkt-theme="document"]'),
    ...document.querySelectorAll<HTMLElement>('[data-mkt-color-scheme]:not([data-mkt-theme="portal"])'),
  ];
  const themed = candidates.find((node) => node !== el) ?? null;
  if (!themed) return false;

  const sync = () => {
    const scheme = themed.getAttribute('data-mkt-color-scheme');
    if (scheme) {
      el.setAttribute('data-mkt-color-scheme', scheme);
      el.style.colorScheme = scheme;
    }

    const dir = themed.getAttribute('dir');
    if (dir) el.setAttribute('dir', dir);
    else el.removeAttribute('dir');

    const style = themed.style;
    for (let i = 0; i < style.length; i++) {
      const prop = style[i];
      if (prop.startsWith('--mkt-')) {
        el.style.setProperty(prop, style.getPropertyValue(prop));
      }
    }
  };

  sync();

  if (getCurrentScope() && typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(sync);
    observer.observe(themed, {
      attributes: true,
      attributeFilter: ['data-mkt-color-scheme', 'dir', 'style'],
    });
    onCleanup(() => observer.disconnect());
  }
  return true;
}
