import { expect, it } from 'vitest';
import { flattenTheme } from '../src/theme/flatten';
import { BUILT_IN_COLORS } from '../src/theme/palettes';

function contrast(a: string, b: string) {
  function luminance(hex: string) {
    const digits = hex.slice(1);
    const full = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits;
    return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
      const v = parseInt(full.slice(2 * i, 2 * i + 2), 16) / 255;
      return sum + weight * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0.05);
  }
  const ratio = luminance(a) / luminance(b);
  return Math.max(ratio, 1 / ratio);
}

it.each(['light', 'dark'] as const)('keeps %s button and muted labels readable', scheme => {
  const tokens = flattenTheme({}, scheme);
  for (const name of Object.keys(BUILT_IN_COLORS)) {
    for (const suffix of ['filled', 'filled-hover']) {
      const alias = tokens[`color-${name}-${suffix}`];
      const bg = tokens[alias.slice(10, -1)];
      expect(contrast(bg, tokens[`color-${name}-on-${suffix}`]), alias).toBeGreaterThanOrEqual(4.5);
    }
  }
  for (const bg of ['color-bg', 'color-bg-subtle']) {
    expect(contrast(tokens[bg], tokens['color-text-dimmed'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens[bg], tokens['color-error'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens[bg], tokens['color-success'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens[bg], tokens['color-warning'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens[bg], tokens['color-info'])).toBeGreaterThanOrEqual(4.5);
  }
  if (scheme === 'light') {
    expect(tokens['color-primary-on-filled']).toBe('#fff');
  }
});
