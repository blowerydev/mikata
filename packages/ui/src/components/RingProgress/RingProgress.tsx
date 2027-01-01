import { renderEffect } from '@mikata/reactivity';
import { _replaceServerNode, adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { RingProgressProps, RingProgressSection } from './RingProgress.types';
import { useProps } from '../../theme/component-defaults';
import './RingProgress.css';

const SVG_NS = 'http://www.w3.org/2000/svg';

function resolveColor(c: string | undefined): string {
  if (!c) return 'var(--mkt-color-primary-6)';
  // A palette name, or a CSS color name if the theme has no such palette.
  return /^[a-z][\w-]*$/i.test(c) ? `var(--mkt-color-${c}-6, ${c})` : c;
}

export function RingProgress(userProps: RingProgressProps = {}): HTMLElement {
  const props = useProps<RingProgressProps>('RingProgress', userProps);

  const label = props.label;

  const buildSvg = (
    size: number,
    thickness: number,
    value: number | undefined,
    sections: RingProgressSection[] | undefined,
    color: string | undefined,
    rootColor: string | undefined,
    roundCaps: boolean | undefined,
  ) => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.setAttribute('class', mergeClasses('mkt-ring-progress__svg', props.classNames?.svg));

    const radius = (size - thickness) / 2;
    const cx = size / 2;
    const cy = size / 2;
    const circumference = 2 * Math.PI * radius;

    const bg = document.createElementNS(SVG_NS, 'circle');
    bg.setAttribute('cx', String(cx));
    bg.setAttribute('cy', String(cy));
    bg.setAttribute('r', String(radius));
    bg.setAttribute('fill', 'none');
    bg.setAttribute('stroke', rootColor || 'var(--mkt-ring-root, var(--mkt-color-gray-2))');
    bg.setAttribute('stroke-width', String(thickness));
    svg.appendChild(bg);

    const segs: RingProgressSection[] =
      sections && sections.length
        ? sections
        : value != null
          ? [{ value, color: color as never }]
          : [];

    let offset = 0;
    for (const seg of segs) {
      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('cx', String(cx));
      circle.setAttribute('cy', String(cy));
      circle.setAttribute('r', String(radius));
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', resolveColor(seg.color as never));
      circle.setAttribute('stroke-width', String(thickness));
      const length = (seg.value / 100) * circumference;
      circle.setAttribute('stroke-dasharray', `${length} ${circumference - length}`);
      circle.setAttribute('stroke-dashoffset', String(-offset));
      if (roundCaps) circle.setAttribute('stroke-linecap', 'round');
      circle.setAttribute('transform', `rotate(-90 ${cx} ${cy})`);
      if (seg.tooltip) {
        const title = document.createElementNS(SVG_NS, 'title');
        title.textContent = seg.tooltip;
        circle.appendChild(title);
      }
      svg.appendChild(circle);
      offset += length;
    }

    return svg;
  };

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-ring-progress', props.class, props.classNames?.root);
    });
    renderEffect(() => {
      const size = props.size ?? 120;
      root.style.width = `${size}px`;
      root.style.height = `${size}px`;
    });

    renderEffect(() => {
      const svg = buildSvg(
        props.size ?? 120,
        props.thickness ?? 12,
        props.value,
        props.sections,
        props.color,
        props.rootColor,
        props.roundCaps,
      );
      // It is always the first. `querySelector` finds nothing on the server.
      const first = root.firstChild;
      if (first?.nodeName.toLowerCase() === 'svg') _replaceServerNode(svg, first);
      else root.insertBefore(svg, first);
    });

    if (label != null) {
      adoptElement<HTMLDivElement>('div', (labelEl) => {
        renderEffect(() => {
          labelEl.className = mergeClasses('mkt-ring-progress__label', props.classNames?.label);
        });
        renderEffect(() => {
          const l = props.label;
          if (l == null) labelEl.replaceChildren();
          else if (l instanceof Node) labelEl.replaceChildren(l);
          else labelEl.textContent = String(l);
        });
      });
    }

    assignRef(props.ref, root);
  });
}
