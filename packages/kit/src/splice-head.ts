/**
 * Inject serialised head tags into a template. Prefer an explicit
 * marker; fall back to inserting before `</head>` when absent so apps
 * work without extra template plumbing. If neither exists, the tags are
 * dropped — the caller had no place to put them.
 *
 * Kept free of Vite/Node-specific imports so both the dev middleware
 * and the adapter-node handler can share it without pulling each
 * other's dependencies.
 */
export function spliceHead(template: string, headTags: string, marker: string): string {
  if (!headTags) return template;
  // Function replacer so `$` patterns in tag content are inserted verbatim.
  if (template.includes(marker)) return template.replace(marker, () => headTags);
  const closeHead = template.indexOf('</head>');
  if (closeHead >= 0) {
    return template.slice(0, closeHead) + headTags + template.slice(closeHead);
  }
  return template;
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyTagAttrs(
  html: string,
  tagName: 'html' | 'body',
  attrs: Record<string, string> | undefined,
): string {
  if (!attrs) return html;
  const entries = Object.entries(attrs);
  if (entries.length === 0) return html;

  const openRe = new RegExp(`<${tagName}(\\s[^>]*)?>`, 'i');
  return html.replace(openRe, (match, existingAttrs = '') => {
    let updated = existingAttrs as string;
    for (const [k, v] of entries) {
      const safeVal = escapeAttrValue(v);
      const attrRe = new RegExp(`(\\s)${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:=(?:"[^"]*"|'[^']*'|[^\\s>]+))?`, 'i');
      if (attrRe.test(updated)) {
        updated = updated.replace(attrRe, `$1${k}="${safeVal}"`);
      } else {
        updated += ` ${k}="${safeVal}"`;
      }
    }
    return `<${tagName}${updated}>`;
  });
}

/**
 * Merge `htmlAttrs` onto the opening `<html>` tag and `bodyAttrs` onto the
 * opening `<body>` tag in an HTML template.
 */
export function spliceDocumentAttrs(
  template: string,
  htmlAttrs?: Record<string, string>,
  bodyAttrs?: Record<string, string>,
): string {
  let out = applyTagAttrs(template, 'html', htmlAttrs);
  out = applyTagAttrs(out, 'body', bodyAttrs);
  return out;
}
