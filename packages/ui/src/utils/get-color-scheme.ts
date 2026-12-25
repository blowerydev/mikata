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
 * outside the ThemeProvider tree (e.g. Modal, Toast, Drawer, Affix). This
 * ensures theming cascades correctly and RTL-aware CSS (`inset-inline-start`,
 * `margin-inline-end`, etc.) resolves to the right physical edge.
 */
export function applyThemeToPortal(el: HTMLElement): void {
  const themed = document.querySelector('[data-mkt-theme]') as HTMLElement | null;
  if (!themed) return;

  const scheme = themed.getAttribute('data-mkt-color-scheme');
  if (scheme) el.setAttribute('data-mkt-color-scheme', scheme);

  const dir = themed.getAttribute('dir');
  if (dir) el.setAttribute('dir', dir);

  const style = themed.style;
  for (let i = 0; i < style.length; i++) {
    const prop = style[i];
    if (prop.startsWith('--mkt-')) {
      el.style.setProperty(prop, style.getPropertyValue(prop));
    }
  }
}
