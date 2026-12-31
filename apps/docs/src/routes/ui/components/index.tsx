import { computed, effect, signal } from '@mikata/reactivity';
import { each, onMount, show } from '@mikata/runtime';
import { useMeta } from '@mikata/kit/head';
import { Link, useRouter } from '@mikata/router';
import { componentGroups } from 'virtual:ui-components';
import { COMPONENT_DEMOS } from '../../../demos';
import {
  categoryForSourceGroup,
  COMPONENT_META,
  componentPath,
  PAIRED_COMPONENTS,
  UI_CATEGORIES,
} from '../../../ui-catalog';

export const nav = { title: 'All components', section: 'UI', order: 11 };

interface GalleryEntry {
  name: string;
  category: string;
  sourceGroup: string;
  summary: string;
  propNames: string[];
  propCount: number;
  companions: string[];
}

const ALL_ENTRIES: GalleryEntry[] = (() => {
  const byName = new Map(
    componentGroups.flatMap((g) => g.components.map((c) => [c.name, { doc: c, group: g.title }])),
  );

  const entries: GalleryEntry[] = [];
  for (const group of componentGroups) {
    const cat = categoryForSourceGroup(group.title);
    for (const comp of group.components) {
      if (PAIRED_COMPONENTS[comp.name]) continue;
      const companions = Object.entries(PAIRED_COMPONENTS)
        .filter(([, parent]) => parent === comp.name)
        .map(([child]) => child);
      const companionProps = companions.flatMap((child) => byName.get(child)?.doc.props ?? []);
      const allProps = [...comp.props, ...companionProps];
      entries.push({
        name: comp.name,
        category: cat.label,
        sourceGroup: group.title,
        summary: COMPONENT_META[comp.name]?.summary ?? '',
        propNames: allProps.map((p) => p.name.toLowerCase()),
        propCount: comp.props.length,
        companions,
      });
    }
  }
  return entries;
})();

const CATEGORY_TABS = ['All', ...UI_CATEGORIES.map((c) => c.label)] as const;

export default function UIComponentsGallery() {
  useMeta({
    title: 'All components - @mikata/ui',
    description: 'Browse every @mikata/ui component visually with interactive previews, category filters, and prop search.',
  });

  const router = useRouter();
  const [filter, setFilter] = signal('');
  const [category, setCategory] = signal<string>('All');
  const [display, setDisplay] = signal<'visual' | 'compact'>('visual');

  onMount(() => {
    effect(() => {
      const params = new URLSearchParams(router.location().search);
      const cat = params.get('category');
      if (cat && CATEGORY_TABS.includes(cat as (typeof CATEGORY_TABS)[number])) {
        setCategory(cat);
      } else {
        setCategory('All');
      }
    });
  });

  const filtered = computed(() => {
    const term = filter().trim().toLowerCase();
    const cat = category();
    return ALL_ENTRIES.filter((entry) => {
      if (cat !== 'All' && entry.category !== cat) return false;
      if (!term) return true;
      return (
        entry.name.toLowerCase().includes(term) ||
        entry.category.toLowerCase().includes(term) ||
        entry.summary.toLowerCase().includes(term) ||
        entry.companions.some((c) => c.toLowerCase().includes(term)) ||
        entry.propNames.some((p) => p.includes(term))
      );
    });
  });

  const clearFilters = () => {
    setFilter('');
    setCategory('All');
  };

  return (
    <article>
      <h1>All components</h1>
      <p>
        Visual directory of every component in <code>@mikata/ui</code>. Click any
        card to open its interactive playground, usage examples, and generated
        TypeScript props reference.
      </p>

      <div class="gallery-toolbar">
        <input
          type="search"
          class="api-filter"
          aria-label="Filter components and props"
          placeholder="Filter by component, category, or prop (e.g. PasswordInput, loading, size)..."
          value={filter()}
          onInput={(e: Event) => setFilter((e.currentTarget as HTMLInputElement).value)}
        />
        <div class="gallery-view-toggle" role="group" aria-label="Display mode">
          <button
            type="button"
            class="gallery-toggle-btn"
            aria-pressed={display() === 'visual'}
            data-active={display() === 'visual' ? 'true' : 'false'}
            onClick={() => setDisplay('visual')}
          >
            Visual cards
          </button>
          <button
            type="button"
            class="gallery-toggle-btn"
            aria-pressed={display() === 'compact'}
            data-active={display() === 'compact' ? 'true' : 'false'}
            onClick={() => setDisplay('compact')}
          >
            Compact list
          </button>
        </div>
      </div>

      <div class="gallery-category-pills" role="group" aria-label="Filter by category">
        {CATEGORY_TABS.map((tab) => (
          <button
            type="button"
            class="gallery-pill"
            aria-pressed={category() === tab}
            data-active={category() === tab ? 'true' : 'false'}
            onClick={() => setCategory(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      <p role="status" class="props-status">
        {() =>
          filter().trim() || category() !== 'All'
            ? `Showing ${filtered().length} of ${ALL_ENTRIES.length} component pages`
            : `${ALL_ENTRIES.length} component pages`}
      </p>

      {show(
        () => filtered().length === 0,
        () => (
          <div class="props-empty">
            <p>
              No components or props match your filter.
            </p>
            <button type="button" onClick={clearFilters}>Clear filters</button>
          </div>
        ),
        () =>
          show(
            () => display() === 'visual',
            () => (
              <div class="component-card-grid">
                {each(
                  filtered,
                  (entry) => {
                    const demo = COMPONENT_DEMOS[entry.name];
                    return (
                      <div class="component-card">
                        <div class="component-card-preview" aria-hidden="true">
                          {demo ? demo.preview() : <code>{entry.name}</code>}
                        </div>
                        <div class="component-card-body">
                          <div class="component-card-head">
                            <Link to={componentPath(entry.name)} class="component-card-title">
                              <code>{entry.name}</code>
                            </Link>
                            <span class="component-card-badge">{entry.category}</span>
                          </div>
                          <p class="component-card-summary">{entry.summary}</p>
                        </div>
                      </div>
                    );
                  },
                  undefined,
                  { key: (e) => e.name },
                )}
              </div>
            ),
            () => (
              <div class="gallery-compact-list">
                {each(
                  filtered,
                  (entry) => (
                    <Link to={componentPath(entry.name)} class="gallery-compact-row">
                      <div class="gallery-compact-main">
                        <div class="gallery-compact-title">
                          <code>{entry.name}</code>
                          <span class="component-card-badge">{entry.category}</span>
                        </div>
                        <p class="gallery-compact-summary">{entry.summary}</p>
                      </div>
                      <span class="gallery-compact-meta">{entry.propCount} props →</span>
                    </Link>
                  ),
                  undefined,
                  { key: (e) => e.name },
                )}
              </div>
            ),
          ),
      )}

      <h2>Where next</h2>
      <ul>
        <li><Link to="/ui/overview">UI overview</Link> covers stylesheet setup and whole-document themes.</li>
        <li><Link to="/ui/theming">Theming</Link> covers palettes, dark mode, and default component props.</li>
        <li><Link to="/ui/utilities">UI utilities</Link> covers reactive helpers like <code>createDisclosure</code> and <code>onHotkeys</code>.</li>
      </ul>
    </article>
  );
}
