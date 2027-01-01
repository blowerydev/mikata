import { createScope, effect, getCurrentScope, onCleanup, signal, type Scope } from '@mikata/reactivity';
import { mergeClasses } from '../../utils/class-merge';
import { onHotkeys } from '../../utils/on-hotkeys';
import { applyThemeToPortal } from '../../utils/get-color-scheme';
import { createBodyPortal } from '../_internal/body-portal';
import { uniqueId } from '../../utils/unique-id';
import { assignRef } from '../../utils/merge-refs';
import { pushDialog } from '../_internal/dialog-stack';
import { Kbd } from '../Kbd';
import { useProps } from '../../theme/component-defaults';
import type { SpotlightAction, SpotlightController, SpotlightProps } from './Spotlight.types';
import './Spotlight.css';

export function createSpotlight(initialOpened = false): SpotlightController {
  const [opened, setOpened] = signal(initialOpened);
  return {
    opened,
    open: () => setOpened(true),
    close: () => setOpened(false),
    toggle: () => setOpened(!opened()),
  };
}

function createSearchIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '11');
  circle.setAttribute('cy', '11');
  circle.setAttribute('r', '8');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'm21 21-4.3-4.3');
  svg.appendChild(circle);
  svg.appendChild(path);
  return svg;
}

function appendHighlighted(container: HTMLElement, text: string, query: string): void {
  if (!query) {
    container.textContent = text;
    return;
  }
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) {
    container.textContent = text;
    return;
  }
  if (idx > 0) container.appendChild(document.createTextNode(text.slice(0, idx)));
  const mark = document.createElement('mark');
  mark.className = 'mkt-spotlight__mark';
  mark.textContent = text.slice(idx, idx + query.length);
  container.appendChild(mark);
  if (idx + query.length < text.length) {
    container.appendChild(document.createTextNode(text.slice(idx + query.length)));
  }
}

export function Spotlight(userProps: SpotlightProps): Comment {
  const props = useProps<SpotlightProps>('Spotlight', userProps);
  return createBodyPortal('mkt-spotlight', () => setupSpotlight(props));
}

function setupSpotlight(props: SpotlightProps): void {
  const controller = props.controller ?? createSpotlight(false);
  const highlightQuery = props.highlightQuery ?? true;
  const limit = props.limit ?? 50;
  const isOpen = () => (props.opened !== undefined ? !!props.opened : controller.opened());
  const close = () => {
    controller.close();
    props.onClose?.();
  };

  const shortcut = props.shortcut === undefined ? 'mod+k' : props.shortcut;
  if (shortcut !== false) {
    const keys = Array.isArray(shortcut) ? shortcut : [shortcut];
    const map: Record<string, (e: KeyboardEvent) => void> = {};
    for (const k of keys) {
      map[k] = (e) => {
        e.preventDefault();
        if (props.opened !== undefined) {
          if (props.opened) props.onClose?.();
        } else {
          controller.toggle();
        }
      };
    }
    onHotkeys(map);
  }

  let portalScope: Scope | null = null;

  const unmountPortal = () => {
    portalScope?.dispose();
    portalScope = null;
  };

  const mountPortal = () => {
    if (portalScope) return;
    portalScope = createScope(() => {
      const id = uniqueId('spotlight');
      const listboxId = `${id}-list`;
      const [query, setQuery] = signal('');
      const [activeIdx, setActiveIdx] = signal(0);

      const getActions = (): SpotlightAction[] => {
        const raw = typeof props.actions === 'function' ? props.actions() : props.actions;
        const q = query().trim().toLowerCase();
        const filtered = q
          ? raw.filter((a) => {
              const hay = [a.label, a.description ?? '', a.group ?? '', ...(a.keywords ?? [])]
                .join(' ')
                .toLowerCase();
              return hay.includes(q);
            })
          : raw;
        return filtered.slice(0, limit);
      };

      const root = document.createElement('div');
      root.className = mergeClasses('mkt-spotlight', props.class, props.classNames?.root);

      const overlay = document.createElement('div');
      overlay.className = mergeClasses('mkt-spotlight__overlay', props.classNames?.overlay);

      const content = document.createElement('div');
      content.className = mergeClasses('mkt-spotlight__content', props.classNames?.content);
      content.setAttribute('role', 'dialog');
      content.setAttribute('aria-modal', 'true');
      content.setAttribute('aria-label', props.placeholder ?? 'Search commands');

      const searchBar = document.createElement('div');
      searchBar.className = 'mkt-spotlight__search-bar';
      const searchIcon = document.createElement('span');
      searchIcon.className = 'mkt-spotlight__search-icon';
      searchIcon.appendChild(createSearchIcon());
      searchBar.appendChild(searchIcon);

      const input = document.createElement('input');
      input.type = 'text';
      input.className = mergeClasses('mkt-spotlight__search', props.classNames?.search);
      input.placeholder = props.placeholder ?? 'Search commands...';
      input.setAttribute('role', 'combobox');
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-controls', listboxId);
      input.setAttribute('aria-autocomplete', 'list');
      input.setAttribute('autofocus', '');
      searchBar.appendChild(input);
      content.appendChild(searchBar);

      const list = document.createElement('div');
      list.id = listboxId;
      list.setAttribute('role', 'listbox');
      list.className = mergeClasses('mkt-spotlight__list', props.classNames?.list);
      list.style.maxHeight = props.maxHeight ?? '22rem';
      content.appendChild(list);

      const footer = document.createElement('div');
      footer.className = mergeClasses('mkt-spotlight__footer', props.classNames?.footer);
      const makeHint = (keys: string[], text: string) => {
        const span = document.createElement('span');
        span.className = 'mkt-spotlight__hint';
        for (const k of keys) span.appendChild(Kbd({ size: 'xs', children: k }));
        span.appendChild(document.createTextNode(text));
        return span;
      };
      footer.appendChild(makeHint(['↑', '↓'], 'Navigate'));
      footer.appendChild(makeHint(['↵'], 'Select'));
      footer.appendChild(makeHint(['Esc'], 'Close'));
      content.appendChild(footer);

      overlay.appendChild(content);
      root.appendChild(overlay);
      applyThemeToPortal(root);
      document.body.appendChild(root);

      const isTop = pushDialog(root, content, close);

      const triggerAction = (action: SpotlightAction | undefined) => {
        if (!action || action.disabled) return;
        close();
        action.onTrigger();
      };

      const renderList = () => {
        const items = getActions();
        const q = query().trim();
        list.replaceChildren();

        if (items.length === 0) {
          const empty = document.createElement('div');
          empty.className = mergeClasses('mkt-spotlight__empty', props.classNames?.empty);
          empty.textContent = props.nothingFound ?? 'No matching commands';
          list.appendChild(empty);
          input.removeAttribute('aria-activedescendant');
          return;
        }

        let currentIdx = activeIdx();
        if (currentIdx >= items.length) {
          currentIdx = 0;
          setActiveIdx(0);
        }

        let lastGroup: string | undefined;
        items.forEach((action, index) => {
          if (action.group && action.group !== lastGroup) {
            lastGroup = action.group;
            const grp = document.createElement('div');
            grp.className = mergeClasses('mkt-spotlight__group', props.classNames?.group);
            grp.textContent = action.group;
            list.appendChild(grp);
          }

          const optId = `${id}-opt-${index}`;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = optId;
          btn.setAttribute('role', 'option');
          const selected = index === currentIdx;
          btn.setAttribute('aria-selected', selected ? 'true' : 'false');
          if (action.disabled) btn.setAttribute('aria-disabled', 'true');
          btn.className = mergeClasses('mkt-spotlight__action', props.classNames?.action);
          btn.tabIndex = -1;

          const main = document.createElement('span');
          main.className = 'mkt-spotlight__action-main';
          if (action.icon) {
            const ic = document.createElement('span');
            ic.className = 'mkt-spotlight__action-icon';
            ic.setAttribute('aria-hidden', 'true');
            ic.appendChild(action.icon.cloneNode(true));
            main.appendChild(ic);
          }
          const textWrap = document.createElement('span');
          textWrap.className = 'mkt-spotlight__action-text';
          const lbl = document.createElement('span');
          lbl.className = 'mkt-spotlight__action-label';
          if (highlightQuery) appendHighlighted(lbl, action.label, q);
          else lbl.textContent = action.label;
          textWrap.appendChild(lbl);
          if (action.description) {
            const desc = document.createElement('span');
            desc.className = 'mkt-spotlight__action-description';
            desc.textContent = action.description;
            textWrap.appendChild(desc);
          }
          main.appendChild(textWrap);
          btn.appendChild(main);

          if (action.shortcut) {
            btn.appendChild(Kbd({ size: 'xs', children: action.shortcut }));
          }

          btn.dataset.actionIdx = String(index);
          list.appendChild(btn);

          if (selected) {
            input.setAttribute('aria-activedescendant', optId);
          }
        });
      };

      const onListClick = (e: MouseEvent) => {
        const btn = (e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-action-idx]') : null);
        if (!btn) return;
        const idx = Number(btn.dataset.actionIdx);
        const items = getActions();
        if (!Number.isNaN(idx)) triggerAction(items[idx]);
      };
      const onListMouseOver = (e: MouseEvent) => {
        const btn = (e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-action-idx]') : null);
        if (!btn || btn.getAttribute('aria-disabled') === 'true') return;
        const idx = Number(btn.dataset.actionIdx);
        if (!Number.isNaN(idx) && idx !== activeIdx()) setActiveIdx(idx);
      };

      effect(renderList);

      const onInput = () => {
        setQuery(input.value);
        setActiveIdx(0);
        props.onQueryChange?.(input.value);
      };

      const onKeyDown = (e: KeyboardEvent) => {
        const items = getActions();
        if (!items.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveIdx((activeIdx() + 1) % items.length);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveIdx((activeIdx() - 1 + items.length) % items.length);
        } else if (e.key === 'Home') {
          e.preventDefault();
          setActiveIdx(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          setActiveIdx(items.length - 1);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          triggerAction(items[activeIdx()]);
        }
      };

      let pointerDownInside = false;
      const onOverlayMouseDown = (e: MouseEvent) => {
        pointerDownInside = e.target !== overlay;
      };
      const onOverlayClick = (e: MouseEvent) => {
        const startedInside = pointerDownInside;
        pointerDownInside = false;
        if (e.target === overlay && !startedInside && isTop()) close();
      };

      list.addEventListener('click', onListClick);
      list.addEventListener('mouseover', onListMouseOver);
      input.addEventListener('input', onInput);
      input.addEventListener('keydown', onKeyDown);
      overlay.addEventListener('mousedown', onOverlayMouseDown);
      overlay.addEventListener('click', onOverlayClick);

      onCleanup(() => {
        list.removeEventListener('click', onListClick);
        list.removeEventListener('mouseover', onListMouseOver);
        input.removeEventListener('input', onInput);
        input.removeEventListener('keydown', onKeyDown);
        overlay.removeEventListener('mousedown', onOverlayMouseDown);
        overlay.removeEventListener('click', onOverlayClick);
      });

      assignRef(props.ref, content);
    });
  };

  effect(() => {
    if (isOpen()) mountPortal();
    else unmountPortal();
  });

  if (getCurrentScope()) {
    onCleanup(unmountPortal);
  }
}
