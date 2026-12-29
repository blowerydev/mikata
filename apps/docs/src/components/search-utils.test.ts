import { describe, expect, it } from 'vitest';
import { filterSearchEntries, highlightSegments, type SearchEntry } from './search-utils';

const sample: SearchEntry[] = [
  { type: 'guide', label: 'Loaders', detail: 'App Framework', path: '/app/loaders' },
  { type: 'guide', label: 'Kit overview', detail: 'App Framework', path: '/routing/kit' },
  { type: 'ui', label: 'DateInput', detail: '@mikata/ui · Dates', path: '/ui/components#DateInput' },
  { type: 'ui', label: 'DatePicker', detail: '@mikata/ui · Dates', path: '/ui/components#DatePicker' },
  { type: 'api', label: 'useLoaderData', detail: '@mikata/kit', path: '/packages/kit#core-apis' },
  { type: 'heading', label: 'Load context', detail: 'Loaders', path: '/app/loaders#load-context' },
];

describe('search-utils', () => {
  it('highlights every token in multi-word queries', () => {
    const segments = highlightSegments('Kit Loaders guide', 'loaders kit');
    const hits = segments.filter((s) => s.match).map((s) => s.text);
    expect(hits).toEqual(['Kit', 'Loaders']);
  });

  it('groups results by category and respects scope filters', () => {
    const all = filterSearchEntries(sample, 'load', 'all');
    expect(all.map((r) => [r.type, r.label, r.groupHeader])).toEqual([
      ['guide', 'Loaders', 'Guides'],
      ['api', 'useLoaderData', 'APIs'],
      ['heading', 'Load context', 'Headings'],
    ]);

    const uiOnly = filterSearchEntries(sample, 'date', 'ui');
    expect(uiOnly.map((r) => [r.label, r.groupHeader])).toEqual([
      ['DateInput', 'UI Components'],
      ['DatePicker', undefined],
    ]);
  });

  it('matches multi-word queries spanning label and detail', () => {
    const matches = filterSearchEntries(sample, 'kit loader', 'all');
    expect(matches.map((r) => r.label)).toEqual(['useLoaderData']);
  });
});
