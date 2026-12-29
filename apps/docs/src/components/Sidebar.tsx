import { Link, useRouter } from '@mikata/router';
import { each, onCleanup, onMount, show } from '@mikata/runtime';
import { renderEffect, signal } from '@mikata/reactivity';
import { createIcon, ChevronDown, ExternalLink, Github } from '@mikata/icons';
import { nav as navEntries } from 'virtual:mikata-nav';
import { sections } from '../sections';

const SIDEBAR_SCROLL_KEY = 'mikata:docs-sidebar-scroll';
const SIDEBAR_OPEN_KEY = 'mikata:docs-sidebar-sections';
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

function normalizePath(path: string): string {
  return path.replace(/\/+$/, '') || '/';
}

function sectionForPath(path: string): string | undefined {
  const clean = normalizePath(path);
  return grouped.find((group) => group.pages.some((page) => page.path === clean))?.title;
}

function defaultOpenState(activeSection?: string): Record<string, boolean> {
  const state: Record<string, boolean> = {};
  for (const section of grouped) {
    // Collapse the 17-item Packages list by default unless viewing a package/API page.
    state[section.title] = section.title !== 'Packages' || section.title === activeSection;
  }
  return state;
}

function readStoredSections(): Record<string, boolean> | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(SIDEBAR_OPEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : null;
  } catch {
    return null;
  }
}

function writeStoredSections(state: Record<string, boolean>): void {
  try {
    globalThis.sessionStorage?.setItem(SIDEBAR_OPEN_KEY, JSON.stringify(state));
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
  let aside: HTMLElement | null = null;
  let pendingScrollTop = 0;
  let restoringScroll = false;
  let revealedPath = '';

  const isSectionOpen = (title: string): boolean => openMap()[title] ?? true;

  const toggleSection = (title: string): void => {
    const next = { ...openMap(), [title]: !isSectionOpen(title) };
    setOpenMap(next);
    writeStoredSections(next);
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
    const stored = readStoredSections();
    if (stored) {
      const active = sectionForPath(router.path());
      setOpenMap({
        ...defaultOpenState(active),
        ...stored,
        ...(active ? { [active]: true } : {}),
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
      writeStoredSections(next);
    }
    if (path === revealedPath) return;
    revealedPath = path;
    scheduleRevealCurrentLink();
  });

  onCleanup(() => {
    saveScroll();
  });

  return (
    <aside aria-label="Documentation" ref={setAside} class="docs-sidebar" onScroll={saveScroll}>
      {each(
        () => grouped,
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
                    (page) => (
                      <li>
                        <Link
                          to={page.path}
                          onClick={(event: MouseEvent) => {
                            if (!props.onSelect || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                            event.preventDefault();
                            props.onSelect(page.path);
                          }}
                        >
                          {page.title}
                        </Link>
                      </li>
                    ),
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
