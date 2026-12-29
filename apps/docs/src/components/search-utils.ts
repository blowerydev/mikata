export type SearchEntryType = 'guide' | 'ui' | 'api' | 'heading';
export type SearchScope = 'all' | SearchEntryType;

export interface SearchEntry {
  type: SearchEntryType;
  label: string;
  detail: string;
  path: string;
}

export interface DisplaySearchEntry extends SearchEntry {
  groupHeader?: string;
}

export const GROUP_LABELS: Record<SearchEntryType, string> = {
  guide: 'Guides',
  ui: 'UI Components',
  api: 'APIs',
  heading: 'Headings',
};

export const GROUP_ORDER: readonly SearchEntryType[] = ['guide', 'ui', 'api', 'heading'];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Splits text into highlighted / plain segments for multi-word search queries. */
export function highlightSegments(
  text: string,
  query: string,
): { text: string; match: boolean }[] {
  const tokens = [...new Set(query.trim().split(/\s+/).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  if (!tokens.length) return [{ text, match: false }];
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern).filter((part) => part.length > 0);
  const lowerTokens = tokens.map((token) => token.toLowerCase());
  return parts.map((part) => ({
    text: part,
    match: lowerTokens.includes(part.toLowerCase()),
  }));
}

/** Filters and groups search entries by category with exact/prefix ranking inside each group. */
export function filterSearchEntries(
  source: readonly SearchEntry[],
  query: string,
  scope: SearchScope,
  limit = 30,
): DisplaySearchEntry[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  const words = term.split(/\s+/);
  const matched = source.filter((item) => {
    if (scope !== 'all' && item.type !== scope) return false;
    const text = (item.label + ' ' + item.detail).toLowerCase();
    return words.every((word) => text.includes(word));
  });

  const ordered: DisplaySearchEntry[] = [];
  for (const groupType of GROUP_ORDER) {
    if (scope !== 'all' && scope !== groupType) continue;
    const bucket = matched
      .filter((item) => item.type === groupType)
      .sort((a, b) => {
        const aExact = Number(a.label.toLowerCase() === term);
        const bExact = Number(b.label.toLowerCase() === term);
        if (aExact !== bExact) return bExact - aExact;
        const aStart = Number(a.label.toLowerCase().startsWith(term));
        const bStart = Number(b.label.toLowerCase().startsWith(term));
        if (aStart !== bStart) return bStart - aStart;
        return a.label.length - b.label.length;
      });
    bucket.forEach((item, idx) => {
      if (ordered.length >= limit) return;
      ordered.push(idx === 0 ? { ...item, groupHeader: GROUP_LABELS[groupType] } : { ...item });
    });
    if (ordered.length >= limit) break;
  }
  return ordered;
}
