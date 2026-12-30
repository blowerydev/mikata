import { Link, useRouter } from '@mikata/router';
import { each, onCleanup, onMount, show } from '@mikata/runtime';
import { renderEffect, signal } from '@mikata/reactivity';
import { createIcon, ChevronDown, ChevronRight, ExternalLink, Github } from '@mikata/icons';
import { nav as navEntries } from 'virtual:mikata-nav';
import { componentGroups } from 'virtual:ui-components';
import { sections } from '../sections';
import {
  categoryForSourceGroup,
  componentPath,
  PAIRED_COMPONENTS,
  UI_CATEGORIES,
} from '../ui-catalog';

const SIDEBAR_SCROLL_KEY = 'mikata:docs-sidebar-scroll';
const SIDEBAR_OPEN_KEY = 'mikata:docs-sidebar-sections';
const SIDEBAR_GROUPS_KEY = 'mikata:docs-sidebar-ui-groups';
let lastSidebarScrollTop = 0;

// Group flat nav entries by section + within-section order. Runs once
// at module load - the entries array is build-time-stable, no need to
// rebuild on every render.
export const grouped = sections.map((title) => ({
  title,
  pages: navEntries
    .filter((e) => e.section === title)
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
}));

// Nested component links keyed by UI category route path (e.g. '/ui/inputs').
interface NestedComponentLink {
  name: string;
  path: string;
}

const COMPONENTS_BY_CATEGORY_HREF = new Map<string, NestedComponentLink[]>();
const CATEGORY_HREF_BY_COMPONENT_PATH = new Map<string, string>();

for (const group of componentGroups) {
  const cat = categoryForSourceGroup(group.title);
  const bucket = COMPONENTS_BY_CATEGORY_HREF.get(cat.href) ?? [];
  for (const comp of group.components) {
    if (PAIRED_COMPONENTS[comp.name]) continue;
    const path = componentPath(comp.name);
    bucket.push({ name: comp.name, path });
    CATEGORY_HREF_BY_COMPONENT_PATH.set(path, cat.href);
  }
  COMPONENTS_BY_CATEGORY_HREF.set(cat.href, bucket);
}

const TYPOGRAPHY_CATEGORY = UI_CATEGORIES.find((c) => c.label === 'Typography');

const sidebarGrouped = grouped.map((section) => {
  if (section.title !== 'UI' || !TYPOGRAPHY_CATEGORY) return section;
  return {
    ...section,
    pages: [
      ...section.pages,
      {
        title: TYPOGRAPHY_CATEGORY.label,
        section: 'UI' as const,
        order: 99,
        path: TYPOGRAPHY_CATEGORY.href,
      },
    ],
  };
});

function normalizePath(path: string): string {
  return path.replace(/\/+$/, '') || '/';
}

function sectionForPath(path: string): string | undefined {
  const clean = normalizePath(path);
  if (clean.startsWith('/ui/')) return 'UI';
  return grouped.find((group) => group.pages.some((page) => page.path === clean))?.title;
}

function uiCategoryForPath(path: string): string | undefined {
  const clean = normalizePath(path);
  if (COMPONENTS_BY_CATEGORY_HREF.has(clean)) return clean;
  return CATEGORY_HREF_BY_COMPONENT_PATH.get(clean);
}

function defaultOpenState(activeSection?: string): Record<string, boolean> {
  const state: Record<string, boolean> = {};
  for (const section of grouped) {
    // Collapse the 16-item Packages list by default unless viewing a package/API page.
    state[section.title] = section.title !== 'Packages' || section.title === activeSection;
  }
  return state;
}

function defaultGroupOpenState(activeCategory?: string): Record<string, boolean> {
  const state: Record<string, boolean> = {};
  for (const cat of UI_CATEGORIES) {
    state[cat.href] = cat.href === activeCategory;
  }
  return state;
}

function readStoredMap(key: string): Record<string, boolean> | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : null;
  } catch {
    return null;
  }
}

function writeStoredMap(key: string, state: Record<string, boolean>): void {
  try {
    globalThis.sessionStorage?.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage errors.
  }
}

function readSidebarScroll(): number {
  try {
    const raw = globalThis.sessionStorage?.getItem(SIDEBAR_SCROLL_KEY);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : lastSidebarScrollTop;
  } catch {
    return lastSidebarScrollTop;
  }
}

function writeSidebarScroll(value: number): void {
  lastSidebarScrollTop = value;
  try {
    globalThis.sessionStorage?.setItem(SIDEBAR_SCROLL_KEY, String(value));
  } catch {
    // Keep the in-memory fallback when storage is unavailable.
  }
}

export function Sidebar(props: { onSelect?: (path: string) => void; showFooter?: boolean } = {}) {
  const router = useRouter();
  const [openMap, setOpenMap] = signal<Record<string, boolean>>(
    defaultOpenState(sectionForPath(router.path())),
  );
  const [openGroups, setOpenGroups] = signal<Record<string, boolean>>(
    defaultGroupOpenState(uiCategoryForPath(router.path())),
  );
  let aside: HTMLElement | null = null;
  let pendingScrollTop = 0;
  let restoringScroll = false;
  let revealedPath = '';

  const isSectionOpen = (title: string): boolean => openMap()[title] ?? true;
  const isGroupOpen = (href: string): boolean => openGroups()[href] ?? false;

  const toggleSection = (title: string): void => {
    const next = { ...openMap(), [title]: !isSectionOpen(title) };
    setOpenMap(next);
    writeStoredMap(SIDEBAR_OPEN_KEY, next);
  };

  const toggleGroup = (href: string): void => {
    const next = { ...openGroups(), [href]: !isGroupOpen(href) };
    setOpenGroups(next);
    writeStoredMap(SIDEBAR_GROUPS_KEY, next);
  };

  const handleLinkClick = (event: MouseEvent, path: string): void => {
    if (!props.onSelect || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    props.onSelect(path);
  };

  const revealCurrentLink = (): void => {
    if (!aside?.isConnected || !aside.clientHeight) return;
    const current = aside.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
    if (!current) return;

    const sidebarRect = aside.getBoundingClientRect();
    const currentRect = current.getBoundingClientRect();
    const margin = 12;
    const above = currentRect.top < sidebarRect.top + margin;
    const below = currentRect.bottom > sidebarRect.bottom - margin;

    if (above || below) {
      aside.scrollTop += above ? currentRect.top - sidebarRect.top - margin
        : currentRect.bottom - sidebarRect.bottom + margin;
      writeSidebarScroll(aside.scrollTop);
    }
  };

  const scheduleRevealCurrentLink = (): void => {
    if (!aside) return;
    if (typeof globalThis.requestAnimationFrame === 'function') {
      globalThis.requestAnimationFrame(revealCurrentLink);
    } else {
      globalThis.setTimeout(revealCurrentLink, 0);
    }
  };

  const setAside = (el: HTMLElement): void => {
    aside = el;
    pendingScrollTop = readSidebarScroll();
    restoringScroll = pendingScrollTop > 0;
    // Ref callbacks run during DOM creation, before the browser gets a
    // chance to paint a remounted sidebar at scrollTop=0.
    if (restoringScroll) aside.scrollTop = pendingScrollTop;
  };

  const saveScroll = (): void => {
    if (restoringScroll) return;
    if (aside?.clientHeight) writeSidebarScroll(aside.scrollTop);
  };

  onMount(() => {
    const activeSection = sectionForPath(router.path());
    const storedSections = readStoredMap(SIDEBAR_OPEN_KEY);
    if (storedSections) {
      setOpenMap({
        ...defaultOpenState(activeSection),
        ...storedSections,
        ...(activeSection ? { [activeSection]: true } : {}),
      });
    }
    const activeCat = uiCategoryForPath(router.path());
    const storedGroups = readStoredMap(SIDEBAR_GROUPS_KEY);
    if (storedGroups) {
      setOpenGroups({
        ...defaultGroupOpenState(activeCat),
        ...storedGroups,
        ...(activeCat ? { [activeCat]: true } : {}),
      });
    }
    if (!aside) return;
    aside.scrollTop = pendingScrollTop;
    restoringScroll = false;
    scheduleRevealCurrentLink();
  });

  renderEffect(() => {
    const path = router.path();
    const active = sectionForPath(path);
    if (active && !isSectionOpen(active)) {
      const next = { ...openMap(), [active]: true };
      setOpenMap(next);
      writeStoredMap(SIDEBAR_OPEN_KEY, next);
    }
    const activeCat = uiCategoryForPath(path);
    if (activeCat && !isGroupOpen(activeCat)) {
      const next = { ...openGroups(), [activeCat]: true };
      setOpenGroups(next);
      writeStoredMap(SIDEBAR_GROUPS_KEY, next);
    }
    if (path === revealedPath) return;
    revealedPath = path;
    scheduleRevealCurrentLink();
  });

  onCleanup(() => {
    saveScroll();
  });

  const renderNestedGroup = (label: string, href: string, items: readonly NestedComponentLink[]) => (
    <li class="docs-sidebar-group" data-open={isGroupOpen(href) ? 'true' : 'false'}>
      <div class="docs-sidebar-group-row">
        <button
          type="button"
          class="docs-sidebar-caret"
          aria-label={`Toggle ${label} components`}
          aria-expanded={isGroupOpen(href)}
          onClick={() => toggleGroup(href)}
        >
          {createIcon(ChevronRight, { size: 12, class: 'docs-sidebar-caret-icon' })}
        </button>
        <Link
          to={href}
          class="docs-sidebar-group-link"
          onClick={(event: MouseEvent) => handleLinkClick(event, href)}
        >
          <span>{label}</span>
          <span class="docs-sidebar-subcount">{items.length}</span>
        </Link>
      </div>
      {show(
        () => isGroupOpen(href),
        () => (
          <ul class="docs-sidebar-children">
            {each(
              () => items,
              (comp) => (
                <li>
                  <Link
                    to={comp.path}
                    onClick={(event: MouseEvent) => handleLinkClick(event, comp.path)}
                  >
                    {comp.name}
                  </Link>
                </li>
              ),
              undefined,
              { key: (c) => c.path },
            )}
          </ul>
        ),
      )}
    </li>
  );

  return (
    <aside aria-label="Documentation" ref={setAside} class="docs-sidebar" onScroll={saveScroll}>
      <div class="docs-sidebar-sections">
        {each(
          () => sidebarGrouped,
          (section) => (
            <div class="docs-sidebar-section" data-open={isSectionOpen(section.title) ? 'true' : 'false'}>
              <button
                type="button"
                class="docs-sidebar-toggle"
                aria-expanded={isSectionOpen(section.title)}
                onClick={() => toggleSection(section.title)}
              >
                <span class="docs-sidebar-title">{section.title}</span>
                <span class="docs-sidebar-meta">
                  <span class="docs-sidebar-count">{section.pages.length}</span>
                  {createIcon(ChevronDown, { size: 13, class: 'docs-sidebar-chevron' })}
                </span>
              </button>
              {show(
                () => isSectionOpen(section.title),
                () => (
                  <ul>
                    {each(
                      () => section.pages,
                      (page) => {
                        const nested = section.title === 'UI'
                          ? COMPONENTS_BY_CATEGORY_HREF.get(page.path)
                          : undefined;
                        if (nested && nested.length > 0) {
                          return renderNestedGroup(page.title, page.path, nested);
                        }
                        return (
                          <li>
                            <Link
                              to={page.path}
                              onClick={(event: MouseEvent) => handleLinkClick(event, page.path)}
                            >
                              {page.title}
                            </Link>
                          </li>
                        );
                      },
                      undefined,
                      { key: (p) => p.path },
                    )}
                  </ul>
                ),
              )}
            </div>
          ),
          undefined,
          { key: (s) => s.title },
        )}
      </div>
      {show(
        () => !!props.showFooter,
        () => (
          <div class="docs-sidebar-footer">
            <a href="https://github.com/blowerydev/mikata" target="_blank" rel="noreferrer">
              {createIcon(Github, { size: 15 })}
              <span>GitHub</span>
            </a>
            <a href="https://github.com/blowerydev/mikata/releases" target="_blank" rel="noreferrer">
              {createIcon(ExternalLink, { size: 14 })}
              <span>Releases</span>
            </a>
            <a
              href={`${(import.meta.env.BASE_URL || '/').replace(/\/+$/, '')}/llms.txt`}
              target="_blank"
              rel="noreferrer"
            >
              {createIcon(ExternalLink, { size: 14 })}
              <span>llms.txt</span>
            </a>
          </div>
        ),
      )}
    </aside>
  );
}
