/**
 * Which JSX elements are SVG. An element that is the root of a component,
 * branch or row is parsed without its parent, so the parser cannot tell.
 */

import type { NodePath, types as BabelTypes } from '@babel/core';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** Tags that only SVG has, in lowercase. Not `svg`, which the parser recognizes anywhere. */
const SVG_TAGS = new Set((
  'animate animateMotion animateTransform circle clipPath defs desc ellipse ' +
  'feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting ' +
  'feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR ' +
  'feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset fePointLight ' +
  'feSpecularLighting feSpotLight feTile feTurbulence filter foreignObject g image line ' +
  'linearGradient marker mask metadata mpath path pattern polygon polyline radialGradient ' +
  'rect set stop switch symbol text textPath tspan use view'
).toLowerCase().split(' '));

/** Tags that are in both HTML and SVG. */
const SHARED_TAGS = new Set(['a', 'script', 'style', 'title']);

/**
 * JSX names of SVG attributes that are spelled differently. The runtime has the
 * same ones in `svg-names.ts`, for spreads. A test keeps the two the same.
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
export function svgAttributeName(name: string): string {
  return Object.hasOwn(SVG_NAMES, name) ? SVG_NAMES[name]! : name;
}

/** SVG elements that have HTML in them. */
const HTML_CONTAINERS = new Set(['desc', 'foreignobject', 'title']);

/** The lowercase tag of a native element, or null for a component. */
function nativeTag(node: BabelTypes.JSXElement): string | null {
  const { name } = node.openingElement;
  return name.type === 'JSXIdentifier' && !/^[A-Z]/.test(name.name) ? name.name.toLowerCase() : null;
}

/**
 * The native element that `path` ends up in, as far as its file shows: looks
 * through components, fragments and functions, but not out of an attribute.
 */
function nativeParent(path: NodePath<BabelTypes.JSXElement>): BabelTypes.JSXElement | null {
  let inAttribute = false;
  for (let parent = path.parentPath as NodePath | null; parent; parent = parent.parentPath) {
    if (parent.isJSXAttribute() || parent.isJSXSpreadAttribute()) inAttribute = true;
    if (!parent.isJSXElement()) continue;
    if (nativeTag(parent.node) !== null) return inAttribute ? null : parent.node;
    // A component's prop goes where the component does.
    inAttribute = false;
  }
  return null;
}

function xmlnsOf(node: BabelTypes.JSXElement): string | undefined {
  for (const attr of node.openingElement.attributes) {
    if (attr.type === 'JSXAttribute' && attr.name.name === 'xmlns' && attr.value?.type === 'StringLiteral') {
      return attr.value.value;
    }
  }
  return undefined;
}

/**
 * Finds the elements with a shared tag that are SVG. Those are the ones with
 * SVG's `xmlns`, and without any `xmlns` the ones in SVG or around SVG shapes.
 * Call it before JSX is transformed, while elements still have their parents.
 */
export function findSharedSvgElements(program: NodePath<BabelTypes.Program>): WeakSet<BabelTypes.JSXElement> {
  const svg = new WeakSet<BabelTypes.JSXElement>();
  const shared: { node: BabelTypes.JSXElement; parent: BabelTypes.JSXElement | null }[] = [];
  program.traverse({
    JSXElement(path) {
      const tag = nativeTag(path.node);
      if (tag === null) return;
      if (SHARED_TAGS.has(tag)) {
        shared.push({ node: path.node, parent: nativeParent(path) });
      } else if (SVG_TAGS.has(tag)) {
        const parent = nativeParent(path);
        if (parent && SHARED_TAGS.has(nativeTag(parent)!)) svg.add(parent);
      }
    },
  });
  // Parents come before what is in them.
  for (const { node, parent } of shared) {
    const xmlns = xmlnsOf(node);
    if (xmlns !== undefined) {
      if (xmlns === SVG_NAMESPACE) svg.add(node);
      else svg.delete(node);
    } else if (parent) {
      const tag = nativeTag(parent)!;
      if (!HTML_CONTAINERS.has(tag) && (tag === 'svg' || isSvgElement(parent, svg))) svg.add(node);
    }
  }
  return svg;
}

/** Whether `node` is an SVG element that the parser only recognizes inside of `<svg>`. */
export function isSvgElement(node: BabelTypes.JSXElement, shared: WeakSet<BabelTypes.JSXElement>): boolean {
  return SVG_TAGS.has(nativeTag(node) ?? '') || shared.has(node);
}
