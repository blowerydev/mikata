/**
 * JSX names of SVG attributes that are spelled differently. Only spreads need
 * them at run time: the compiler has the same ones in its `svg.ts`, and writes
 * other attributes under their real names.
 */
export const SVG_NAMES: Record<string, string> = {
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeDashoffset: 'stroke-dashoffset',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
  fillRule: 'fill-rule',
  clipRule: 'clip-rule',
  clipPath: 'clip-path',
  dominantBaseline: 'dominant-baseline',
  textAnchor: 'text-anchor',
  xlinkHref: 'xlink:href',
};

/** The name of the attribute that the JSX name `name` stands for on an SVG element. */
export function _svgAttributeName(name: string): string {
  return Object.hasOwn(SVG_NAMES, name) ? SVG_NAMES[name]! : name;
}
