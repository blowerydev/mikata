import { JSDOM } from 'jsdom';
import type { PackageDoc } from './package-docs';
import type { ComponentGroup } from './ui-props';

export const DOCS_SITE_URL = 'https://blowerydev.github.io/mikata';
export const DOCS_BASE_PATH = '/mikata';

export interface HtmlToMarkdownOptions {
  baseUrl?: string;
  basePath?: string;
}

const SKIP_CLASSES = new Set([
  'heading-anchor',
  'pkg-badges',
  'props-toolbar',
  'props-status',
  'api-filter',
  'api-pkg-filters',
  'example-strip',
  'playground-preview',
  'playground-controls',
  'playground-copy',
  'component-card-preview',
  'comp-example-stage',
  'demo-theme-card',
  'demo-fields',
  'demo-table',
]);

const SKIP_TAGS = new Set(['svg', 'style', 'script', 'button', 'input', 'select', 'textarea']);

function hasSkipClass(el: Element): boolean {
  for (const cls of el.classList) {
    if (SKIP_CLASSES.has(cls)) return true;
  }
  return false;
}

function escapeTableCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeInlineWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ');
}

function rewriteHref(rawHref: string, baseUrl: string, basePath: string): string {
  if (!rawHref) return rawHref;
  if (/^(https?:|mailto:|#)/i.test(rawHref)) return rawHref;

  const [pathPart, hashPart] = rawHref.split('#');
  let route = pathPart;
  if (basePath && route.startsWith(basePath + '/')) {
    route = route.slice(basePath.length);
  } else if (basePath && route === basePath) {
    route = '/';
  }

  if (!route.startsWith('/')) return rawHref;
  const cleanRoute = route.replace(/\/+$/, '') || '/';
  const mdPath = cleanRoute === '/' ? '/llms.txt' : `${cleanRoute}.md`;
  return `${baseUrl}${mdPath}${hashPart ? `#${hashPart}` : ''}`;
}

function renderCodeFence(code: string, lang: string, title?: string): string {
  const cleaned = code.replace(/\r\n/g, '\n').replace(/^\n+|\n+$/g, '');
  if (!cleaned) return '';
  const fence = cleaned.includes('```') ? '~~~~' : '```';
  const header = title ? `**${title}**\n\n` : '';
  return `${header}${fence}${lang}\n${cleaned}\n${fence}`;
}

function extractInline(node: Node, baseUrl: string, basePath: string): string {
  if (node.nodeType === 3) {
    return normalizeInlineWhitespace(node.textContent ?? '');
  }
  if (node.nodeType !== 1) return '';

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (SKIP_TAGS.has(tag) || hasSkipClass(el)) return '';

  if (tag === 'br') return '\n';

  if (tag === 'code') {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return '';
    const ticks = text.includes('`') ? '``' : '`';
    const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
    return `${ticks}${pad}${text}${pad}${ticks}`;
  }

  if (tag === 'kbd') {
    const text = (el.textContent ?? '').trim();
    return text ? `\`${text}\`` : '';
  }

  if (tag === 'strong' || tag === 'b') {
    const inner = renderInlineChildren(el, baseUrl, basePath).trim();
    return inner ? `**${inner}**` : '';
  }

  if (tag === 'em' || tag === 'i') {
    const inner = renderInlineChildren(el, baseUrl, basePath).trim();
    return inner ? `*${inner}*` : '';
  }

  if (tag === 'a') {
    const text = renderInlineChildren(el, baseUrl, basePath).trim();
    const href = el.getAttribute('href') ?? '';
    if (!text) return '';
    if (!href) return text;
    return `[${text}](${rewriteHref(href, baseUrl, basePath)})`;
  }

  if (tag === 'span' && el.classList.contains('api-kind-badge')) {
    const text = (el.textContent ?? '').trim();
    return text ? ` (${text})` : '';
  }

  if (tag === 'small') {
    const text = renderInlineChildren(el, baseUrl, basePath).trim();
    return text ? ` — ${text}` : '';
  }

  return renderInlineChildren(el, baseUrl, basePath);
}

function renderInlineChildren(el: Element, baseUrl: string, basePath: string): string {
  let out = '';
  for (const child of el.childNodes) {
    out += extractInline(child, baseUrl, basePath);
  }
  return out
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1');
}

function renderTable(table: Element, baseUrl: string, basePath: string): string {
  const rows: string[][] = [];
  const headRows = [...table.querySelectorAll('thead tr')];
  const bodyRows = [...table.querySelectorAll('tbody tr')];
  const allRows = headRows.length || bodyRows.length
    ? [...headRows, ...bodyRows]
    : [...table.querySelectorAll('tr')];

  for (const tr of allRows) {
    const cells = [...tr.children]
      .filter((c) => c.tagName === 'TH' || c.tagName === 'TD')
      .map((cell) => escapeTableCell(renderInlineChildren(cell, baseUrl, basePath)));
    if (cells.length > 0) rows.push(cells);
  }

  if (rows.length === 0) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  const normalize = (row: string[]) =>
    Array.from({ length: colCount }, (_, i) => row[i] ?? '');

  const header = normalize(rows[0]!);
  const sep = header.map(() => '---');
  const body = rows.slice(1).map(normalize);

  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ];
  return lines.join('\n');
}

function renderList(list: Element, baseUrl: string, basePath: string, depth = 0): string {
  const ordered = list.tagName.toLowerCase() === 'ol';
  const indent = '  '.repeat(depth);
  const items: string[] = [];
  let index = 1;

  for (const child of list.children) {
    if (child.tagName.toLowerCase() !== 'li') continue;
    const prefix = ordered ? `${index++}. ` : '- ';
    const inlineParts: string[] = [];
    const nestedLists: string[] = [];

    for (const node of child.childNodes) {
      if (node.nodeType === 1) {
        const tag = (node as Element).tagName.toLowerCase();
        if (tag === 'ul' || tag === 'ol') {
          nestedLists.push(renderList(node as Element, baseUrl, basePath, depth + 1));
          continue;
        }
      }
      inlineParts.push(extractInline(node, baseUrl, basePath));
    }

    const line = inlineParts.join('').replace(/[ \t]+/g, ' ').trim();
    if (line) {
      items.push(`${indent}${prefix}${line}`);
    }
    for (const nested of nestedLists) {
      if (nested) items.push(nested);
    }
  }

  return items.join('\n');
}

function renderBlocks(container: Element, baseUrl: string, basePath: string): string[] {
  const blocks: string[] = [];

  for (const node of container.childNodes) {
    if (node.nodeType === 3) {
      const text = normalizeInlineWhitespace(node.textContent ?? '').trim();
      if (text) blocks.push(text);
      continue;
    }
    if (node.nodeType !== 1) continue;

    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (SKIP_TAGS.has(tag) || hasSkipClass(el)) continue;

    // Package manager tabs → clean bash fence
    if (el.classList.contains('pm-tabs')) {
      const code = el.querySelector('pre code')?.textContent ?? '';
      const fence = renderCodeFence(code, 'bash');
      if (fence) blocks.push(fence);
      continue;
    }

    // Highlighted code block wrapper
    if (el.classList.contains('codeblock-wrapper')) {
      const title = el.querySelector('.codeblock-title')?.textContent?.trim();
      const pre = el.querySelector('pre');
      const lang = pre?.getAttribute('data-lang') ?? '';
      const code = pre?.querySelector('code')?.textContent ?? pre?.textContent ?? '';
      const fence = renderCodeFence(code, lang, title);
      if (fence) blocks.push(fence);
      continue;
    }

    // Interactive playground → keep only generated JSX code snippet if present
    if (el.classList.contains('playground')) {
      const snippet = el.querySelector('.playground-code code')?.textContent ?? '';
      const fence = renderCodeFence(snippet, 'tsx');
      if (fence) blocks.push(fence);
      continue;
    }

    // Callout aside → blockquote
    if (tag === 'aside' && el.classList.contains('callout')) {
      const title = el.querySelector('.callout-title')?.textContent?.trim() || 'Note';
      const bodyEl = el.querySelector('.callout-body');
      const bodyBlocks = bodyEl ? renderBlocks(bodyEl, baseUrl, basePath) : [];
      if (bodyBlocks.length > 0) {
        const [first, ...rest] = bodyBlocks;
        const combined = [`**${title}:** ${first}`, ...rest].join('\n\n');
        blocks.push(
          combined
            .split('\n')
            .map((line) => (line ? `> ${line}` : '>'))
            .join('\n'),
        );
      }
      continue;
    }

    // Component chip lists → comma-separated inline code
    if (el.classList.contains('component-list') || el.classList.contains('pkg-exports-list')) {
      const items = [...el.children]
        .map((child) => extractInline(child, baseUrl, basePath).trim())
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push(items.join(', '));
      }
      continue;
    }

    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text = renderInlineChildren(el, baseUrl, basePath).trim();
      if (text) blocks.push(`${'#'.repeat(level)} ${text}`);
      continue;
    }

    if (tag === 'p') {
      const text = renderInlineChildren(el, baseUrl, basePath).trim();
      if (text) blocks.push(text);
      continue;
    }

    if (tag === 'pre') {
      const lang = el.getAttribute('data-lang') ?? '';
      const code = el.querySelector('code')?.textContent ?? el.textContent ?? '';
      const fence = renderCodeFence(code, lang);
      if (fence) blocks.push(fence);
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      const rendered = renderList(el, baseUrl, basePath);
      if (rendered) blocks.push(rendered);
      continue;
    }

    if (tag === 'table') {
      const rendered = renderTable(el, baseUrl, basePath);
      if (rendered) blocks.push(rendered);
      continue;
    }

    if (tag === 'dl') {
      const entries: string[] = [];
      let currentTerm = '';
      const processChild = (child: Element) => {
        const cTag = child.tagName.toLowerCase();
        if (cTag === 'dt') {
          currentTerm = renderInlineChildren(child, baseUrl, basePath).trim();
        } else if (cTag === 'dd') {
          const def = renderInlineChildren(child, baseUrl, basePath).trim();
          if (currentTerm && def) entries.push(`- **${currentTerm}**: ${def}`);
          else if (def) entries.push(`- ${def}`);
          currentTerm = '';
        } else if (cTag === 'div') {
          for (const grand of child.children) processChild(grand);
        }
      };
      for (const child of el.children) processChild(child);
      if (entries.length > 0) blocks.push(entries.join('\n'));
      continue;
    }

    if (tag === 'blockquote') {
      const inner = renderBlocks(el, baseUrl, basePath).join('\n\n');
      if (inner) {
        blocks.push(
          inner
            .split('\n')
            .map((line) => (line ? `> ${line}` : '>'))
            .join('\n'),
        );
      }
      continue;
    }

    if (tag === 'hr') {
      blocks.push('---');
      continue;
    }

    // Generic containers (section, div, article, details, etc.)
    blocks.push(...renderBlocks(el, baseUrl, basePath));
  }

  return blocks;
}

/**
 * Extracts `<article>` (or the document body) from prerendered Mikata docs HTML
 * and converts it into clean Markdown suitable for LLM consumption.
 */
export function htmlToMarkdown(html: string, opts: HtmlToMarkdownOptions = {}): string {
  const baseUrl = opts.baseUrl ?? DOCS_SITE_URL;
  const basePath = opts.basePath ?? DOCS_BASE_PATH;
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  const root = doc.querySelector('article') ?? doc.querySelector('main') ?? doc.body;
  const blocks = renderBlocks(root, baseUrl, basePath);
  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Renders a structured `PackageDoc` entry as clean Markdown. */
export function renderPackageDocMarkdown(
  pkg: PackageDoc,
  opts: { baseUrl?: string; forNpmReadme?: boolean } = {},
): string {
  const baseUrl = opts.baseUrl ?? DOCS_SITE_URL;
  const lines: string[] = [];

  if (opts.forNpmReadme) {
    lines.push('<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->', '');
  }

  lines.push(`# ${pkg.title}`, '', pkg.description, '');

  lines.push('## Install', '', '```bash', pkg.install.trim(), '```', '');

  if (pkg.whenToUse.length > 0) {
    lines.push('## When to use', '');
    for (const item of pkg.whenToUse) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  if (pkg.imports.length > 0) {
    lines.push('## Exports', '');
    for (const imp of pkg.imports) {
      lines.push(`- \`${imp}\``);
    }
    lines.push('');
  }

  if (pkg.apis.length > 0) {
    lines.push('## Core APIs', '', '| API | Kind | Use |', '| --- | --- | --- |');
    for (const api of pkg.apis) {
      lines.push(
        `| \`${escapeTableCell(api.name)}\` | ${escapeTableCell(api.kind)} | ${escapeTableCell(api.description)} |`,
      );
    }
    lines.push('');
  }

  lines.push(
    '## Example',
    '',
    renderCodeFence(pkg.example, pkg.exampleLang ?? 'tsx'),
    '',
  );

  if (pkg.related.length > 0) {
    lines.push('## Documentation', '');
    for (const link of pkg.related) {
      const target = opts.forNpmReadme
        ? `${baseUrl}${link.href}`
        : `${baseUrl}${link.href}.md`;
      lines.push(`- [${link.label}](${target})`);
    }
    if (opts.forNpmReadme) {
      lines.push(`- [Package reference](${baseUrl}/packages/${pkg.slug})`);
      lines.push(`- [LLM documentation index (llms.txt)](${baseUrl}/llms.txt)`);
    }
    lines.push('');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Renders all `@mikata/ui` component prop tables as clean Markdown. */
export function renderUiPropsMarkdown(groups: readonly ComponentGroup[]): string {
  const total = groups.reduce((sum, g) => sum + g.components.length, 0);
  const lines: string[] = [
    '# `@mikata/ui` Component Props Reference',
    '',
    `${total} components extracted directly from \`@mikata/ui\` TypeScript declarations.`,
    '',
    'Common conventions: unless stated otherwise, components accept `class` and `ref` for the root element; multi-part components accept `classNames`; `MikataColor` accepts any built-in palette or custom theme color; sizes are `\'xs\'` through `\'xl\'`.',
    '',
  ];

  for (const group of groups) {
    lines.push(`## ${group.title}`, '');
    for (const comp of group.components) {
      lines.push(`### ${comp.name}`, '');
      if (comp.props.length === 0) {
        lines.push('_No component-specific props._', '');
        continue;
      }
      lines.push('| Prop | Type | Required | Description |', '| --- | --- | --- | --- |');
      for (const prop of comp.props) {
        lines.push(
          `| \`${escapeTableCell(prop.name)}\` | \`${escapeTableCell(prop.type)}\` | ${prop.required ? 'Yes' : 'No'} | ${escapeTableCell(prop.description)} |`,
        );
      }
      lines.push('');
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Renders the global API index grouped by package. */
export function renderApiIndexMarkdown(
  packages: readonly PackageDoc[],
  baseUrl = DOCS_SITE_URL,
): string {
  const lines: string[] = [
    '# Mikata API Index',
    '',
    'Every documented public API across all Mikata packages.',
    '',
  ];

  for (const pkg of packages) {
    lines.push(`## [${pkg.title}](${baseUrl}/packages/${pkg.slug}.md)`, '');
    lines.push('| API | Kind | Description |', '| --- | --- | --- |');
    for (const api of pkg.apis) {
      lines.push(
        `| \`${escapeTableCell(api.name)}\` | ${escapeTableCell(api.kind)} | ${escapeTableCell(api.description)} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
