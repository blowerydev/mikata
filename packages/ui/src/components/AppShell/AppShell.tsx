import { getCurrentScope, onCleanup, renderEffect, signal } from '@mikata/reactivity';
import { _withoutHydration, adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { AppShellProps, AppShellSection } from './AppShell.types';
import { useProps } from '../../theme/component-defaults';
import './AppShell.css';

const SPACE_TOKENS: Record<string, string> = {
  xs: 'var(--mkt-space-2)',
  sm: 'var(--mkt-space-3)',
  md: 'var(--mkt-space-4)',
  lg: 'var(--mkt-space-5)',
  xl: 'var(--mkt-space-6)',
};

const toSize = (v: number | string | undefined, fallback: string): string => {
  if (v == null) return fallback;
  if (typeof v === 'number') return `${v}px`;
  return SPACE_TOKENS[v] ?? v;
};

const readCollapsed = (s: AppShellSection | undefined): boolean => {
  if (!s) return true;
  const c = s.collapsed;
  return typeof c === 'function' ? !!c() : !!c;
};

const isStaticallyOmitted = (s: AppShellSection | undefined): boolean => {
  if (!s) return true;
  if (typeof s.collapsed === 'function') return false;
  if (s.collapsedSize != null) return false;
  return s.collapsed === true && s.collapseRemoves !== false;
};

const effectiveSectionSize = (s: AppShellSection | undefined, fallback: string): string => {
  if (!s) return '0px';
  const collapsed = readCollapsed(s);
  if (!collapsed) return toSize(s.size, fallback);
  if (s.collapsedSize != null) return toSize(s.collapsedSize, '0px');
  return s.collapseRemoves !== false ? '0px' : toSize(s.size, fallback);
};

export function AppShell(userProps: AppShellProps): HTMLElement {
  const props = useProps<AppShellProps>('AppShell', userProps);

  // Reading a section builds its `children`, before the element they belong in
  // is adopted. Build them fresh, or they would claim the shell's own nodes;
  // `fillSection` then puts them in place of the server's copy.
  const { header, footer, navbar, aside } = _withoutHydration(() => ({
    header: props.header,
    footer: props.footer,
    navbar: props.navbar,
    aside: props.aside,
  }));
  const breakpoint = props.breakpoint ?? 768;

  const mql =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && breakpoint > 0
      ? window.matchMedia(`(max-width: ${breakpoint}px)`)
      : null;
  const [isMobile, setIsMobile] = signal<boolean>(mql?.matches ?? false);
  if (mql && typeof mql.addEventListener === 'function') {
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener('change', onChange);
    if (getCurrentScope()) {
      onCleanup(() => mql.removeEventListener('change', onChange));
    }
  }

  const syncSectionCollapse = (el: HTMLElement, s: AppShellSection) => {
    renderEffect(() => {
      const collapsed = readCollapsed(s);
      if (collapsed && s.collapsedSize != null) {
        delete el.dataset.collapsed;
        delete el.dataset.collapsedRemoved;
        el.dataset.rail = '';
      } else if (collapsed && s.collapseRemoves !== false) {
        delete el.dataset.collapsed;
        delete el.dataset.rail;
        el.dataset.collapsedRemoved = '';
      } else if (collapsed) {
        delete el.dataset.collapsedRemoved;
        delete el.dataset.rail;
        el.dataset.collapsed = '';
      } else {
        delete el.dataset.collapsed;
        delete el.dataset.collapsedRemoved;
        delete el.dataset.rail;
      }
    });
  };

  const fillSection = (el: HTMLElement, s: AppShellSection) => {
    if (s.children.parentNode !== el) el.replaceChildren(s.children);
  };

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-app-shell', props.class, props.classNames?.root);
    });

    renderEffect(() => {
      if (isMobile()) root.dataset.mobile = '';
      else delete root.dataset.mobile;
    });

    renderEffect(() => {
      root.style.setProperty('--_shell-header', effectiveSectionSize(header, '60px'));
      root.style.setProperty('--_shell-footer', effectiveSectionSize(footer, '60px'));
      root.style.setProperty('--_shell-navbar', effectiveSectionSize(navbar, '260px'));
      root.style.setProperty('--_shell-aside', effectiveSectionSize(aside, '260px'));
      const padding = props.padding;
      if (padding != null) root.style.setProperty('--_shell-padding', toSize(padding, '0px'));
      else root.style.removeProperty('--_shell-padding');
    });

    if (header && !isStaticallyOmitted(header)) {
      adoptElement<HTMLElement>('header', (el) => {
        renderEffect(() => {
          el.className = mergeClasses('mkt-app-shell__header', props.classNames?.header);
        });
        if (header['aria-label']) el.setAttribute('aria-label', header['aria-label']);
        syncSectionCollapse(el, header);
        fillSection(el, header);
      });
    }

    if (navbar && !isStaticallyOmitted(navbar)) {
      adoptElement<HTMLElement>('aside', (el) => {
        renderEffect(() => {
          el.className = mergeClasses('mkt-app-shell__navbar', props.classNames?.navbar);
        });
        el.setAttribute('aria-label', navbar['aria-label'] ?? 'Navigation');
        syncSectionCollapse(el, navbar);
        fillSection(el, navbar);
      });
    }

    if (aside && !isStaticallyOmitted(aside)) {
      adoptElement<HTMLElement>('aside', (el) => {
        renderEffect(() => {
          el.className = mergeClasses('mkt-app-shell__aside', props.classNames?.aside);
        });
        if (aside['aria-label']) el.setAttribute('aria-label', aside['aria-label']);
        syncSectionCollapse(el, aside);
        fillSection(el, aside);
      });
    }

    adoptElement<HTMLElement>('main', (main) => {
      renderEffect(() => {
        main.className = mergeClasses('mkt-app-shell__main', props.classNames?.main);
      });
      appendChildren(main, () => props.children);
    });

    if (footer && !isStaticallyOmitted(footer)) {
      adoptElement<HTMLElement>('footer', (el) => {
        renderEffect(() => {
          el.className = mergeClasses('mkt-app-shell__footer', props.classNames?.footer);
        });
        if (footer['aria-label']) el.setAttribute('aria-label', footer['aria-label']);
        syncSectionCollapse(el, footer);
        fillSection(el, footer);
      });
    }

    assignRef(props.ref, root);
  });
}
