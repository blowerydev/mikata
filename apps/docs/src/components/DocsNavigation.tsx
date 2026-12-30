import { computed, createSelector, effect, signal } from '@mikata/reactivity';
import { each, onCleanup, onMount, show } from '@mikata/runtime';
import { Link, useRouter } from '@mikata/router';
import { createIcon, Menu, Search, ChevronDown, Edit, ExternalLink } from '@mikata/icons';
import { Drawer, Kbd, Modal } from '@mikata/ui';
import { apis, outlines, uiComponents, version } from 'virtual:docs-index';
import { grouped, Sidebar } from './Sidebar';
import {
  filterSearchEntries,
  GROUP_LABELS,
  highlightSegments,
  type DisplaySearchEntry,
  type SearchEntry,
  type SearchScope,
} from './search-utils';

export type { SearchEntry, SearchEntryType, SearchScope } from './search-utils';
export { filterSearchEntries, highlightSegments } from './search-utils';

const SCOPE_OPTIONS: readonly { value: SearchScope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'guide', label: 'Guides' },
  { value: 'ui', label: 'UI' },
  { value: 'api', label: 'APIs' },
  { value: 'heading', label: 'Headings' },
];

const RECENT_STORAGE_KEY = 'mikata-docs-recent-search';
const MAX_RECENT = 4;

const pages = grouped.flatMap((group) => group.pages);
const normalize = (path: string) => path.replace(/\/+$/, '') || '/';
function headings(path: string) {
  if (outlines[path]) return outlines[path];
  if (path.startsWith('/packages/')) return outlines['/packages/[package]'] ?? [];
  if (path.startsWith('/ui/components/')) return outlines['/ui/components/[component]'] ?? [];
  return [];
}

const HIDDEN_OUTLINE_HEADINGS = new Set(['Where next', 'Where to next', 'Related']);

const entries: SearchEntry[] = [
  ...pages.map((page): SearchEntry => ({
    type: 'guide',
    label: page.title,
    detail: page.section,
    path: page.path,
  })),
  ...uiComponents.map((comp): SearchEntry => ({
    type: 'ui',
    label: comp.name,
    detail: `@mikata/ui · ${comp.group}`,
    path: comp.path,
  })),
  ...apis.map((api): SearchEntry => ({
    type: 'api',
    label: api.name,
    detail: api.package,
    path: api.path,
  })),
  ...pages.flatMap((page) =>
    headings(page.path)
      .filter((h) => !HIDDEN_OUTLINE_HEADINGS.has(h.title) && !page.path.startsWith('/packages/'))
      .map((h): SearchEntry => ({
        type: 'heading',
        label: h.title,
        detail: page.title,
        path: page.path + '#' + h.id,
      })),
  ),
];

const QUICK_JUMP_PATHS = [
  '/start/introduction',
  '/core/reactivity',
  '/routing/kit',
  '/ui/overview',
  '/ui/components',
  '/api',
  '/faq',
];

const quickJumps: SearchEntry[] = QUICK_JUMP_PATHS
  .map((path) => entries.find((item) => item.type === 'guide' && item.path === path))
  .filter((item): item is SearchEntry => item !== undefined);

function readRecent(): SearchEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SearchEntry =>
          item &&
          typeof item.label === 'string' &&
          typeof item.detail === 'string' &&
          typeof item.path === 'string' &&
          typeof item.type === 'string',
      )
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

function saveRecent(item: SearchEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const next = [item, ...readRecent().filter((existing) => existing.path !== item.path)].slice(
      0,
      MAX_RECENT,
    );
    window.localStorage?.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
}

function moveFocus() {
  const main = document.getElementById('main-content');
  const hash = window.location.hash.slice(1);
  const target = (hash && document.getElementById(hash)) || main;
  if (target) {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}

function HighlightedText(props: { text: string; query: string }) {
  const segments = computed(() => highlightSegments(props.text, props.query));
  return (
    <span>
      {each(segments, (seg) =>
        seg.match ? <mark>{seg.text}</mark> : <span>{seg.text}</span>,
      )}
    </span>
  );
}

function SearchPanel(props: { close: () => void }) {
  const router = useRouter();
  const [query, setQuery] = signal('');
  const [scope, setScope] = signal<SearchScope>('all');
  const [active, setActive] = signal(0);
  const [recent, setRecent] = signal<SearchEntry[]>([]);

  onMount(() => {
    setRecent(readRecent());
  });

  const results = computed<DisplaySearchEntry[]>(() => {
    const term = query().trim();
    if (!term) {
      const currentScope = scope();
      if (currentScope !== 'all') {
        const scoped = entries.filter((item) => item.type === currentScope).slice(0, 10);
        return scoped.map((item, idx) =>
          idx === 0 ? { ...item, groupHeader: GROUP_LABELS[currentScope] } : { ...item },
        );
      }
      const list: DisplaySearchEntry[] = [];
      const recentList = recent();
      recentList.forEach((item, idx) => {
        list.push(idx === 0 ? { ...item, groupHeader: 'Recent' } : { ...item });
      });
      const recentPaths = new Set(recentList.map((r) => r.path));
      const suggested = quickJumps.filter((item) => !recentPaths.has(item.path));
      suggested.forEach((item, idx) => {
        list.push(idx === 0 ? { ...item, groupHeader: 'Quick jumps' } : { ...item });
      });
      return list;
    }
    return filterSearchEntries(entries, term, scope());
  });

  async function select(item: SearchEntry) {
    saveRecent(item);
    props.close();
    await router.navigate(item.path);
    await router.whenReady();
    moveFocus();
  }

  function keydown(e: KeyboardEvent) {
    if (e.isComposing || !results().length) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = results()[active()];
      if (target) void select(target);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const length = results().length;
      const next = (active() + (e.key === 'ArrowDown' ? 1 : -1) + length) % length;
      setActive(next);
      document.getElementById('result-' + next)?.scrollIntoView({ block: 'nearest' });
    }
  }

  return (
    <Modal title="Search documentation" onClose={props.close} size="md" class="docs-search">
      <div>
        <input
          type="search"
          autoFocus
          role="combobox"
          aria-label="Search documentation"
          aria-expanded="true"
          aria-controls="docs-results"
          aria-autocomplete="list"
          aria-activedescendant={results().length ? 'result-' + active() : ''}
          placeholder="Search guides, UI components, headings, and APIs"
          onKeyDown={keydown}
          onInput={(e: Event) => {
            setQuery((e.currentTarget as HTMLInputElement).value);
            setActive(0);
            const box = document.getElementById('docs-results');
            if (box) box.scrollTop = 0;
          }}
        />
        <div class="docs-search-scopes" role="group" aria-label="Filter search results by category">
          {SCOPE_OPTIONS.map((opt) => (
            <button
              type="button"
              class="docs-search-scope"
              aria-pressed={scope() === opt.value}
              data-active={scope() === opt.value ? 'true' : 'false'}
              onClick={() => {
                setScope(opt.value);
                setActive(0);
                const box = document.getElementById('docs-results');
                if (box) box.scrollTop = 0;
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div id="docs-results" role="listbox" aria-label="Results">
          {each(results, (item, index) => (
            <div class="docs-result-entry">
              {show(
                () => !!item.groupHeader,
                () => (
                  <div class="docs-search-group" role="presentation">
                    {item.groupHeader}
                  </div>
                ),
              )}
              <div
                role="option"
                id={'result-' + index()}
                aria-selected={index() === active()}
                onMouseEnter={() => setActive(index())}
                onClick={() => void select(item)}
              >
                <span class="docs-result-label">
                  <HighlightedText text={item.label} query={query()} />
                </span>
                <small class="docs-result-detail">
                  <HighlightedText text={item.detail} query={query()} />
                </small>
              </div>
            </div>
          ))}
        </div>
        <div role="status" class="docs-hint">
          {show(
            () => results().length > 0,
            () => (
              <span class="docs-hint-keys">
                <Kbd size="xs">↑</Kbd><Kbd size="xs">↓</Kbd> to choose · <Kbd size="xs">↵</Kbd> to open · <Kbd size="xs">Esc</Kbd> to close
              </span>
            ),
            () => <span>No results. Try a shorter term or switch to All.</span>,
          )}
        </div>
      </div>
    </Modal>
  );
}

const REALM_LINKS = [
  { label: 'Guides', to: '/start/introduction', match: (p: string) => p.startsWith('/start/') || p.startsWith('/core/') || p.startsWith('/state/') || p.startsWith('/tooling/') || p === '/faq' || p === '/routing/router' },
  { label: 'Kit', to: '/routing/kit', match: (p: string) => p.startsWith('/app/') || p === '/routing/kit' },
  { label: 'UI', to: '/ui/overview', match: (p: string) => p.startsWith('/ui/') },
  { label: 'API', to: '/api', match: (p: string) => p === '/api' || p.startsWith('/packages/') },
] as const;

const OPEN_SEARCH_EVENT = 'mikata:open-search';

export function openDocsSearch(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_SEARCH_EVENT));
  }
}

function githubEditUrl(path: string): string {
  const base = 'https://github.com/blowerydev/mikata/edit/main/apps/docs/';
  if (path.startsWith('/packages/')) return base + 'package-docs.ts';
  if (path === '/ui/components') return base + 'src/routes/ui/components/index.tsx';
  if (path.startsWith('/ui/components/')) return base + 'src/routes/ui/components/[component].tsx';
  if (path === '/') return base + 'src/routes/index.tsx';
  return base + 'src/routes' + path + '.tsx';
}

function staticAssetUrl(relativePath: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  return `${base}/${relativePath.replace(/^\/+/, '')}`;
}

function markdownPageUrl(path: string): string {
  if (path === '/') return staticAssetUrl('llms.txt');
  if (path.startsWith('/ui/components/')) return staticAssetUrl('ui/components.md');
  return staticAssetUrl(`${path.replace(/^\/+/, '')}.md`);
}

export function DocsTools() {
  const router = useRouter();
  const [panel, setPanel] = signal<'menu' | 'search' | null>(null);
  const [shortcutLabel, setShortcutLabel] = signal('Ctrl K');
  const close = () => setPanel(null);
  const openSearch = () => setPanel('search');
  const keydown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.isComposing || document.querySelector('[aria-modal="true"]')) return;
    const shortcut = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
    const slash = e.key === '/' && !(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]');
    if (shortcut || slash) {
      e.preventDefault();
      setPanel('search');
    }
  };
  onMount(() => {
    if (typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)) {
      setShortcutLabel('⌘K');
    }
    document.addEventListener('keydown', keydown);
    window.addEventListener(OPEN_SEARCH_EVENT, openSearch);
    const desktop = window.matchMedia('(min-width: 901px)');
    const resize = () => { if (desktop.matches && panel() === 'menu') close(); };
    desktop.addEventListener('change', resize);
    onCleanup(() => {
      document.removeEventListener('keydown', keydown);
      window.removeEventListener(OPEN_SEARCH_EVENT, openSearch);
      desktop.removeEventListener('change', resize);
    });
  });
  async function selected(path: string) {
    close();
    await router.navigate(path);
    await router.whenReady();
    moveFocus();
  }
  const currentPath = () => normalize(router.path());
  return (
    <div class="docs-tools">
      <button class="docs-menu" type="button" aria-label="Open navigation" aria-haspopup="dialog"
        aria-expanded={panel() === 'menu'} onClick={() => setPanel('menu')}>{createIcon(Menu, { size: 19 })}</button>
      <Link to="/" class="brand">Mikata</Link>
      <details class="docs-version" onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          const details = e.currentTarget as HTMLDetailsElement;
          details.open = false;
          details.querySelector('summary')?.focus();
        }
      }} onFocusOut={(e: FocusEvent) => {
        const details = e.currentTarget as HTMLDetailsElement;
        if (!details.contains(e.relatedTarget as Node | null)) details.open = false;
      }}>
        <summary>v{version}{createIcon(ChevronDown, { size: 14 })}</summary>
        <nav aria-label="Versions" onClick={(event: MouseEvent) => {
          const details = (event.currentTarget as HTMLElement).closest('details');
          if (details) details.open = false;
        }}>
          <Link to="/start/introduction">{'v' + version + ' · Current'}</Link>
          <a href={staticAssetUrl('llms.txt')} target="_blank" rel="noopener noreferrer">llms.txt (AI docs)</a>
          <a href="https://github.com/blowerydev/mikata/releases" target="_blank" rel="noopener noreferrer">Release history</a>
          <a href="https://github.com/blowerydev/mikata/tree/main/apps/docs" target="_blank" rel="noopener noreferrer">Main branch</a>
        </nav>
      </details>
      <nav class="docs-realms" aria-label="Documentation sections">
        {REALM_LINKS.map((realm) => (
          <Link
            to={realm.to}
            class="docs-realm-link"
            data-active={realm.match(currentPath()) ? 'true' : 'false'}
          >
            {realm.label}
          </Link>
        ))}
      </nav>
      <button type="button" class="docs-find" aria-label="Search documentation" aria-keyshortcuts="Control+k Meta+k /"
        aria-haspopup="dialog" onClick={() => setPanel('search')}>
        {createIcon(Search, { size: 17 })}<span>Search docs</span><kbd>{shortcutLabel()}</kbd>
      </button>
      {show(() => panel() === 'menu', () => (
        <Drawer position="left" size="min(88vw, 320px)" onClose={close} title="Documentation" class="docs-drawer">
          <Sidebar onSelect={selected} showFooter />
        </Drawer>
      ))}
      {show(() => panel() === 'search', () => <SearchPanel close={close} />)}
    </div>
  );
}

export function PageHeaderMeta() {
  const router = useRouter();
  const currentPath = () => normalize(router.path());
  const currentSection = computed(() => {
    const path = currentPath();
    if (path === '/') return '';
    if (path.startsWith('/ui/components/')) return 'UI';
    return pages.find((page) => page.path === path)?.section ?? '';
  });
  const items = computed(() => {
    const path = currentPath();
    if (path === '/') return [];
    return headings(path).filter((h) => !HIDDEN_OUTLINE_HEADINGS.has(h.title));
  });

  return (
    <div class="docs-page-meta">
      {show(() => !!currentSection(), () => (
        <div class="docs-eyebrow" aria-label="Section">{currentSection()}</div>
      ))}
      {show(() => items().length > 0, () => (
        <details class="docs-mobile-outline">
          <summary>
            <span>On this page</span>
            {createIcon(ChevronDown, { size: 14 })}
          </summary>
          <nav aria-label="On this page (mobile)">
            {each(items, (item) => (
              <a
                href={'#' + item.id}
                onClick={(event: MouseEvent) => {
                  const details = (event.currentTarget as HTMLElement).closest('details');
                  if (details) details.open = false;
                }}
              >
                {item.title}
              </a>
            ))}
          </nav>
        </details>
      ))}
    </div>
  );
}

export function Outline() {
  const router = useRouter();
  const items = computed(() => {
    const path = normalize(router.path());
    if (path === '/') return [];
    return headings(path).filter((h) => !HIDDEN_OUTLINE_HEADINGS.has(h.title));
  });
  const [activeId, setActiveId] = signal('');
  const isActive = createSelector(activeId);

  onMount(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    effect(() => {
      const list = items();
      setActiveId(list[0]?.id ?? '');
      const els = list
        .map((h) => document.getElementById(h.id))
        .filter((el): el is HTMLElement => el !== null);
      if (!els.length) return;
      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible[0]?.target.id) setActiveId(visible[0].target.id);
        },
        { rootMargin: '-64px 0px -70% 0px', threshold: 0 },
      );
      for (const el of els) observer.observe(el);

      const onScroll = () => {
        const atBottom =
          window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24;
        if (atBottom) setActiveId(els[els.length - 1]!.id);
      };
      window.addEventListener('scroll', onScroll, { passive: true });

      onCleanup(() => {
        observer.disconnect();
        window.removeEventListener('scroll', onScroll);
      });
    });
  });

  const editHref = () => githubEditUrl(normalize(router.path()));
  const mdHref = () => markdownPageUrl(normalize(router.path()));

  return (
    <nav class="docs-outline" aria-label="On this page">
      {show(() => items().length > 0, () => <strong>On this page</strong>)}
      {each(items, item => (
        <a
          href={'#' + item.id}
          aria-current={isActive(item.id) ? 'location' : undefined}
          onClick={() => setActiveId(item.id)}
        >
          {item.title}
        </a>
      ))}
      {show(() => items().length > 0, () => (
        <div class="docs-outline-footer">
          <a href={editHref()} target="_blank" rel="noopener noreferrer" class="docs-outline-edit">
            {createIcon(Edit, { size: 13 })}
            <span>Edit on GitHub</span>
          </a>
          <a href={mdHref()} target="_blank" rel="noopener noreferrer" class="docs-outline-edit">
            {createIcon(ExternalLink, { size: 13 })}
            <span>View as Markdown</span>
          </a>
          <a href={staticAssetUrl('llms.txt')} target="_blank" rel="noopener noreferrer" class="docs-outline-edit">
            {createIcon(ExternalLink, { size: 13 })}
            <span>llms.txt</span>
          </a>
        </div>
      ))}
    </nav>
  );
}

export function PageLinks() {
  const router = useRouter();
  const adjacent = computed(() => {
    const path = normalize(router.path());
    if (path === '/') return [];
    const index = pages.findIndex(page => page.path === path);
    if (index < 0) return [];
    return [pages[index - 1], pages[index + 1]].flatMap((page, i) =>
      page ? [{ ...page, next: i === 1 }] : []);
  });
  return (
    <nav class="docs-adjacent" aria-label="Adjacent pages">
      {each(adjacent, page => (
        <Link
          to={page.path}
          aria-label={(page.next ? 'Next page, ' : 'Previous page, ') + page.title}
          class={page.next ? 'docs-adjacent-card next' : 'docs-adjacent-card previous'}
        >
          <span class="docs-adjacent-meta">
            {page.next ? `${page.section} · Next →` : `← Previous · ${page.section}`}
          </span>
          <span class="docs-adjacent-title">{page.title}</span>
        </Link>
      ))}
    </nav>
  );
}
