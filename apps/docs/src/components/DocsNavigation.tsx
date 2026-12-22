import { computed, signal } from '@mikata/reactivity';
import { each, onCleanup, onMount, show } from '@mikata/runtime';
import { Link, useRouter } from '@mikata/router';
import { createIcon, Menu, Search, ChevronDown } from '@mikata/icons';
import { Drawer, Modal } from '@mikata/ui';
import { apis, outlines, version } from 'virtual:docs-index';
import { grouped, Sidebar } from './Sidebar';

const pages = grouped.flatMap(group => group.pages);
const normalize = (path: string) => path.replace(/\/+$/, '') || '/';
function headings(path: string) {
  return outlines[path] ?? (path.startsWith('/packages/') ? outlines['/packages/[package]'] : []) ?? [];
}

const entries = [
  ...pages.map(page => ({ label: page.title, detail: page.section, path: page.path })),
  ...apis.map(api => ({ label: api.name, detail: api.package, path: api.path })),
  ...pages.flatMap(page => headings(page.path)
    .filter(h => h.title !== 'Where next' && !page.path.startsWith('/packages/'))
    .map(h => ({ label: h.title, detail: page.title, path: page.path + '#' + h.id }))),
];

function moveFocus() {
  const main = document.getElementById('main-content');
  const hash = window.location.hash.slice(1);
  const target = (hash && document.getElementById(hash)) || main;
  if (target) {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}

function SearchPanel(props: { close: () => void }) {
  const router = useRouter();
  const [query, setQuery] = signal('');
  const [active, setActive] = signal(0);
  const results = computed(() => {
    const term = query().trim().toLowerCase();
    if (!term) return entries.slice(0, 8);
    const words = term.split(/\s+/);
    return entries.filter(item => {
      const text = (item.label + ' ' + item.detail).toLowerCase();
      return words.every(word => text.includes(word));
    }).sort((a, b) => Number(b.label.toLowerCase().startsWith(term)) -
      Number(a.label.toLowerCase().startsWith(term))).slice(0, 30);
  });
  async function select(path: string) {
    props.close();
    await router.navigate(path);
    await router.whenReady();
    moveFocus();
  }
  function keydown(e: KeyboardEvent) {
    if (e.isComposing || !results().length) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      void select(results()[active()]!.path);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const length = results().length;
      setActive((active() + (e.key === 'ArrowDown' ? 1 : -1) + length) % length);
      document.getElementById('result-' + active())?.scrollIntoView({ block: 'nearest' });
    }
  }
  return (
    <Modal title="Search documentation" onClose={props.close} size="md" class="docs-search">
      <div>
        <input type="search" autoFocus role="combobox" aria-label="Search documentation"
          aria-expanded="true" aria-controls="docs-results" aria-autocomplete="list"
          aria-activedescendant={results().length ? 'result-' + active() : ''}
          placeholder="Search guides, headings and APIs"
          onKeyDown={keydown}
          onInput={(e: Event) => {
            setQuery((e.currentTarget as HTMLInputElement).value);
            setActive(0);
            document.getElementById('docs-results')!.scrollTop = 0;
          }} />
        <div id="docs-results" role="listbox" aria-label="Results">
          {each(results, (item, index) => (
            <div role="option" id={'result-' + index()} aria-selected={index() === active()}
              onClick={() => void select(item.path)}>
              <span>{item.label}</span><small>{item.detail}</small>
            </div>
          ))}
        </div>
        <div role="status" class="docs-hint">
          {results().length ? '↑ ↓ to choose · Enter to open · Esc to close' : 'No results. Try a shorter term.'}
        </div>
      </div>
    </Modal>
  );
}

export function DocsTools() {
  const router = useRouter();
  const [panel, setPanel] = signal<'menu' | 'search' | null>(null);
  const close = () => setPanel(null);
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
    document.addEventListener('keydown', keydown);
    const desktop = window.matchMedia('(min-width: 901px)');
    const resize = () => { if (desktop.matches && panel() === 'menu') close(); };
    desktop.addEventListener('change', resize);
    onCleanup(() => {
      document.removeEventListener('keydown', keydown);
      desktop.removeEventListener('change', resize);
    });
  });
  async function selected(path: string) {
    close();
    await router.navigate(path);
    await router.whenReady();
    moveFocus();
  }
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
          <a href="https://github.com/blowerydev/mikata/releases">Release history</a>
          <a href="https://github.com/blowerydev/mikata/tree/main/apps/docs">Main branch</a>
        </nav>
      </details>
      <button type="button" class="docs-find" aria-label="Search documentation" aria-keyshortcuts="Control+k Meta+k /"
        aria-haspopup="dialog" onClick={() => setPanel('search')}>
        {createIcon(Search, { size: 17 })}<span>Search docs</span><kbd>/</kbd>
      </button>
      {show(() => panel() === 'menu', () => (
        <Drawer position="left" size="min(88vw, 320px)" onClose={close} title="Documentation" class="docs-drawer">
          <Sidebar onSelect={selected} />
        </Drawer>
      ))}
      {show(() => panel() === 'search', () => <SearchPanel close={close} />)}
    </div>
  );
}

export function Outline() {
  const router = useRouter();
  const items = computed(() => headings(normalize(router.path())));
  return (
    <nav class="docs-outline" aria-label="On this page">
      {show(() => items().length > 0, () => <strong>On this page</strong>)}
      {each(items, item => <a href={'#' + item.id}>{item.title}</a>)}
    </nav>
  );
}

export function PageLinks() {
  const router = useRouter();
  const adjacent = computed(() => {
    const path = normalize(router.path());
    const index = pages.findIndex(page => page.path === path);
    if (index < 0 && path !== '/') return [];
    return [pages[index - 1], pages[index + 1]].flatMap((page, i) =>
      page ? [{ ...page, next: i === 1 }] : []);
  });
  return (
    <nav class="docs-adjacent" aria-label="Adjacent pages">
      {each(adjacent, page => (
        <Link to={page.path} aria-label={(page.next ? 'Next page, ' : 'Previous page, ') + page.title} class={page.next ? 'next' : 'previous'}>
          {page.title}
        </Link>
      ))}
    </nav>
  );
}
