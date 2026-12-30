/**
 * Dark-scheme base-token overrides (semantic colors + shadows).
 * Palette shades stay the same; per-palette semantic aliases are emitted
 * by `flattenTheme` (light/light-hover via color-mix, border shifts, etc.).
 */
export const darkTheme: Record<string, string> = {
  'color-text': '#e4e6eb',
  'color-text-dimmed': '#989ea6',
  'color-text-inverse': '#16171a',
  'color-bg': '#16171a',
  'color-bg-subtle': '#1e2024',
  'color-bg-hover': '#282b30',
  'color-bg-elevated': '#25272c',
  'color-border': '#32353c',
  'color-border-strong': '#495057',
  'color-focus-ring': '#4dabf7',
  'color-error': '#ff6b6b',
  'color-success': '#51cf66',
  'color-warning': '#fcc419',
  'color-info': '#4dabf7',

  'shadow-xs': '0 1px 2px rgba(0,0,0,0.3)',
  'shadow-sm': '0 1px 3px rgba(0,0,0,0.4), 0 1px 2px rgba(0,0,0,0.3)',
  'shadow-md': '0 4px 6px rgba(0,0,0,0.4), 0 2px 4px rgba(0,0,0,0.3)',
  'shadow-lg': '0 10px 15px rgba(0,0,0,0.4), 0 4px 6px rgba(0,0,0,0.3)',
  'shadow-xl': '0 20px 25px rgba(0,0,0,0.4), 0 10px 10px rgba(0,0,0,0.3)',
};
