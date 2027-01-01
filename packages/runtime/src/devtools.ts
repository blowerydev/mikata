/**
 * Mikata DevTools - in-page debugging overlay + console API.
 *
 * Installs window.__MIKATA_DEVTOOLS__ for console-based inspection
 * and renders a floating panel showing reactive state at a glance.
 *
 * Only activated in dev mode. Zero cost in production.
 */

import {
  getGraphSnapshot,
  getStats,
  findNodeById,
  type DebugNodeSnapshot,
} from '@mikata/reactivity';
import { createDevToolsAPI, type MikataDevTools } from './devtools/api';
import {
  countComponents,
  findComponentForElement,
  getComponentTree,
  trackComponent,
  type ComponentTreeSnapshot,
} from './devtools/component-tree';
import { escapeHtml, formatMs, formatValue, formatValueFull, timeSince } from './devtools/format';
import { openSource, parseStackFrames, shortenFrame, type ParsedFrame } from './devtools/stack';
import { applyLayout, clampLayout, makeDraggable, makeResizable, saveLayout } from './devtools/layout';
import { DEVTOOLS_STYLES } from './devtools/styles';

export { trackComponent };
export { parseStackFrames } from './devtools/stack';

// ---------------------------------------------------------------------------
// Panel state
// ---------------------------------------------------------------------------

/** What is in the page. The panel is in its shadow root, out of reach of the app's styles. */
let hostEl: HTMLElement | null = null;
let overlayEl: HTMLElement | null = null;
let overlayVisible = false;
let refreshTimer: ReturnType<typeof setInterval> | null = null;

const expandedNodes = new Set<number>();
const activeTab = { current: 'overview' as 'overview' | 'signals' | 'effects' | 'components' };
const filter = { query: '', ownerOnly: false };
/** Stops the timer only: what the user does in the panel still shows. */
let paused = false;
/** A button is down in the panel's body. Replacing the rows now would lose the click. */
let pressing = false;
let pickerActive = false;
let highlightEl: HTMLElement | null = null;

// ---------------------------------------------------------------------------
// Overlay construction
// ---------------------------------------------------------------------------

function createOverlay(): HTMLElement {
  hostEl = document.createElement('mikata-devtools');
  hostEl.id = '__mikata-devtools__';
  const shadow = hostEl.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = DEVTOOLS_STYLES;
  const overlay = document.createElement('div');
  overlay.className = '__mdt-panel';
  shadow.append(style, overlay);
  overlay.innerHTML = `
    <div class="__mdt-resize"></div>
    <div class="__mdt-header">
      <span class="__mdt-title">Mikata DevTools</span>
      <div class="__mdt-btns">
        <button class="__mdt-btn" id="__mdt-pick" title="Inspect element - click a DOM node to find its component">Pick</button>
        <button class="__mdt-btn" id="__mdt-pause" title="Pause auto-refresh (every 500ms)">Pause</button>
        <button class="__mdt-btn" id="__mdt-close" aria-label="Close">X</button>
      </div>
    </div>
    <div class="__mdt-tab-bar">
      <button class="__mdt-tab active" data-tab="overview">Overview</button>
      <button class="__mdt-tab" data-tab="signals">Signals</button>
      <button class="__mdt-tab" data-tab="effects">Effects</button>
      <button class="__mdt-tab" data-tab="components">Components</button>
    </div>
    <div class="__mdt-toolbar" id="__mdt-toolbar" style="display:none">
      <input id="__mdt-search" placeholder="Filter by label or owner…" type="text" />
    </div>
    <div class="__mdt-content" id="__mdt-body"></div>
  `;

  overlay.querySelector('#__mdt-close')!.addEventListener('click', hideOverlay);
  overlay.querySelector('#__mdt-pause')!.addEventListener('click', (e) => {
    paused = !paused;
    (e.currentTarget as HTMLElement).classList.toggle('active', paused);
    (e.currentTarget as HTMLElement).textContent = paused ? 'Resume' : 'Pause';
    if (!paused) refreshContent();
  });
  overlay.querySelector('#__mdt-pick')!.addEventListener('click', (e) => {
    togglePicker(e.currentTarget as HTMLElement);
  });

  const tabs = overlay.querySelectorAll('.__mdt-tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activeTab.current = (tab as HTMLElement).dataset.tab as typeof activeTab.current;
      expandedNodes.clear();
      refreshContent();
    });
  });

  const searchInput = overlay.querySelector('#__mdt-search') as HTMLInputElement;
  searchInput.addEventListener('input', () => {
    filter.query = searchInput.value.toLowerCase();
    refreshContent();
  });
  // The app sees the host as the target and not an input, so a shortcut on a
  // single key would run while typing.
  for (const type of ['keydown', 'keypress', 'keyup'] as const) {
    searchInput.addEventListener(type, (e) => {
      if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
    });
  }

  overlay.querySelector('#__mdt-body')!.addEventListener('pointerdown', () => { pressing = true; });
  const release = () => { pressing = false; };
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);

  makeDraggable(overlay);
  makeResizable(overlay);

  return overlay;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function refreshContent(): void {
  if (!overlayEl) return;
  const body = overlayEl.querySelector('#__mdt-body') as HTMLElement;
  const toolbar = overlayEl.querySelector('#__mdt-toolbar') as HTMLElement;
  if (!body) return;

  const showToolbar = activeTab.current === 'signals' || activeTab.current === 'effects';
  toolbar.style.display = showToolbar ? 'flex' : 'none';

  switch (activeTab.current) {
    case 'overview': renderOverview(body); break;
    case 'signals': renderNodes(body, 'signals'); break;
    case 'effects': renderNodes(body, 'effects'); break;
    case 'components': renderComponentTree(body); break;
  }
}

function renderOverview(body: HTMLElement): void {
  const stats = getStats();
  const graph = getGraphSnapshot();

  // Top slowest effects (by lastRunMs)
  const allEffects = [...graph.effects, ...graph.renderEffects]
    .filter((e) => e.lastRunMs != null)
    .sort((a, b) => (b.lastRunMs ?? 0) - (a.lastRunMs ?? 0))
    .slice(0, 5);

  // Most-updated signals
  const allSignals = [...graph.signals, ...graph.computeds]
    .sort((a, b) => b.updateCount - a.updateCount)
    .slice(0, 5);

  body.innerHTML = `
    <div class="__mdt-section">
      <div class="__mdt-section-title">Reactive Nodes</div>
      <div class="__mdt-stat-grid">
        <div class="__mdt-stat"><div class="__mdt-stat-value">${stats.signals}</div><div class="__mdt-stat-label">Signals</div></div>
        <div class="__mdt-stat"><div class="__mdt-stat-value">${stats.computeds}</div><div class="__mdt-stat-label">Computed</div></div>
        <div class="__mdt-stat"><div class="__mdt-stat-value">${stats.effects}</div><div class="__mdt-stat-label">Effects</div></div>
        <div class="__mdt-stat"><div class="__mdt-stat-value">${stats.renderEffects}</div><div class="__mdt-stat-label">Render Fx</div></div>
        <div class="__mdt-stat"><div class="__mdt-stat-value">${countComponents()}</div><div class="__mdt-stat-label">Components</div></div>
        <div class="__mdt-stat"><div class="__mdt-stat-value" style="color:${stats.dirty > 0 ? '#e74c3c' : '#4ade80'}">${stats.dirty}</div><div class="__mdt-stat-label">Dirty</div></div>
      </div>
    </div>
    <div class="__mdt-section">
      <div class="__mdt-section-title">Slowest effects</div>
      ${allEffects.length === 0
        ? '<div class="__mdt-empty">No effect runs recorded yet</div>'
        : allEffects.map((e) => `
          <div class="__mdt-node">
            <div class="__mdt-node-row">
              <div class="__mdt-node-left">
                <span class="__mdt-badge ${e.kind === 'effect' ? '__mdt-badge-effect' : '__mdt-badge-render'}">${e.kind === 'effect' ? 'FX' : 'RFX'}</span>
                <span class="__mdt-node-label">${escapeHtml(e.label ?? `#${e.id}`)}</span>
                ${e.owner ? `<span class="__mdt-node-owner">in &lt;${escapeHtml(e.owner.label)} /&gt;</span>` : ''}
              </div>
              <span class="__mdt-node-value">${formatMs(e.lastRunMs)}</span>
            </div>
          </div>`).join('')}
    </div>
    <div class="__mdt-section">
      <div class="__mdt-section-title">Most updated signals</div>
      ${allSignals.length === 0
        ? '<div class="__mdt-empty">No signal updates recorded</div>'
        : allSignals.map((n) => `
          <div class="__mdt-node">
            <div class="__mdt-node-row">
              <div class="__mdt-node-left">
                <span class="__mdt-badge ${n.kind === 'signal' ? '__mdt-badge-signal' : '__mdt-badge-computed'}">${n.kind === 'signal' ? 'SIG' : 'CMP'}</span>
                <span class="__mdt-node-label">${escapeHtml(n.label ?? `#${n.id}`)}</span>
                ${n.owner ? `<span class="__mdt-node-owner">in &lt;${escapeHtml(n.owner.label)} /&gt;</span>` : ''}
              </div>
              <span class="__mdt-node-value">${n.updateCount}× changes</span>
            </div>
          </div>`).join('')}
    </div>
    <div class="__mdt-section">
      <div class="__mdt-section-title">Console API</div>
      <div style="color:#888;font-size:11px;line-height:1.55">
        <code style="color:#7ec8e3">__MIKATA_DEVTOOLS__.graph()</code> - full graph<br>
        <code style="color:#7ec8e3">.inspect(id)</code> - node details<br>
        <code style="color:#7ec8e3">.why(id)</code> / <code style="color:#7ec8e3">.subscribers(id)</code> - dependency chain<br>
        <code style="color:#7ec8e3">.search("label")</code> - find by label<br>
        <code style="color:#7ec8e3">.findComponent(el)</code> - DOM element → component
      </div>
    </div>
  `;
}

function renderNodes(body: HTMLElement, which: 'signals' | 'effects'): void {
  const graph = getGraphSnapshot();
  const all = which === 'signals'
    ? [...graph.signals, ...graph.computeds]
    : [...graph.effects, ...graph.renderEffects];

  const visible = all.filter((n) => matchesFilter(n));
  if (visible.length === 0) {
    body.innerHTML = `<div class="__mdt-empty">No ${which === 'signals' ? 'signals or computed values' : 'effects'} ${filter.query ? 'match the filter' : ''}</div>`;
    return;
  }

  frameIndex.clear();
  body.innerHTML = visible.map((n) => renderNodeRow(n, which)).join('');

  body.querySelectorAll<HTMLElement>('.__mdt-node').forEach((el) => {
    const id = Number(el.dataset.id);
    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.__mdt-chip')) return;
      if ((e.target as HTMLElement).closest('.__mdt-frame')) return;
      if (expandedNodes.has(id)) expandedNodes.delete(id);
      else expandedNodes.add(id);
      refreshContent();
    });
  });
  body.querySelectorAll<HTMLElement>('.__mdt-frame[data-frame]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const key = Number((el as HTMLElement).dataset.frame);
      const frame = frameIndex.get(key);
      if (frame) void openSource(frame);
    });
  });
  body.querySelectorAll<HTMLElement>('.__mdt-chip[data-nav]').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = Number((chip as HTMLElement).dataset.nav);
      const node = findNodeById(target);
      if (!node) return;
      activeTab.current =
        node.kind === 'signal' || node.kind === 'computed' ? 'signals' : 'effects';
      overlayEl?.querySelectorAll('.__mdt-tab').forEach((t) => {
        t.classList.toggle('active', (t as HTMLElement).dataset.tab === activeTab.current);
      });
      expandedNodes.clear();
      expandedNodes.add(target);
      refreshContent();
    });
  });
}

function renderNodeRow(n: DebugNodeSnapshot, which: 'signals' | 'effects'): string {
  const expanded = expandedNodes.has(n.id);
  const badge =
    n.kind === 'signal' ? '__mdt-badge-signal' :
    n.kind === 'computed' ? '__mdt-badge-computed' :
    n.kind === 'effect' ? '__mdt-badge-effect' : '__mdt-badge-render';
  const badgeText =
    n.kind === 'signal' ? 'SIG' : n.kind === 'computed' ? 'CMP' :
    n.kind === 'effect' ? 'FX' : 'RFX';

  const primaryValue = which === 'signals'
    ? formatValue(n.value)
    : `${n.sourceCount} dep${n.sourceCount !== 1 ? 's' : ''}`;

  const meta: string[] = [];
  if (n.updateCount > 0) meta.push(`${n.updateCount}× changed`);
  if (n.lastChangedAt > 0) meta.push(`${timeSince(n.lastChangedAt)} ago`);
  if (n.lastRunMs != null) meta.push(`last ${formatMs(n.lastRunMs)}`);
  if (n.totalRunMs != null) meta.push(`total ${formatMs(n.totalRunMs)}`);
  meta.push(`${n.subscriberCount} subs`);

  return `
    <div class="__mdt-node ${expanded ? 'expanded' : ''}" data-id="${n.id}">
      <div class="__mdt-node-row">
        <div class="__mdt-node-left">
          <span class="__mdt-badge ${badge}">${badgeText}</span>
          <span class="__mdt-node-label">${escapeHtml(n.label ?? `#${n.id}`)}</span>
          ${n.owner ? `<span class="__mdt-node-owner">in &lt;${escapeHtml(n.owner.label)} /&gt;</span>` : ''}
          ${n.dirty ? '<span class="__mdt-dirty"> dirty</span>' : ''}
        </div>
        <span class="__mdt-node-value">${primaryValue}</span>
      </div>
      <div class="__mdt-meta">${meta.join(' · ')}</div>
      ${expanded ? renderNodeDetail(n) : ''}
    </div>`;
}

function renderNodeDetail(n: DebugNodeSnapshot): string {
  const sources = n.sources.map((id) => {
    const src = findNodeById(id);
    return src
      ? `<span class="__mdt-chip" data-nav="${id}">${escapeHtml(src.label ?? `#${id}`)}</span>`
      : `<span class="__mdt-chip">#${id}</span>`;
  }).join(' ');
  const subs = n.subscribers.map((id) => {
    const sub = findNodeById(id);
    return sub
      ? `<span class="__mdt-chip" data-nav="${id}">${escapeHtml(sub.label ?? `#${id}`)}</span>`
      : `<span class="__mdt-chip">#${id}</span>`;
  }).join(' ');

  return `
    <div class="__mdt-node-detail">
      <div class="__mdt-detail-row"><span class="__mdt-detail-label">id</span>#${n.id}</div>
      <div class="__mdt-detail-row"><span class="__mdt-detail-label">version</span>${n.version}</div>
      ${n.value !== undefined ? `<div class="__mdt-detail-row"><span class="__mdt-detail-label">value</span>${escapeHtml(formatValueFull(n.value))}</div>` : ''}
      <div class="__mdt-detail-row"><span class="__mdt-detail-label">sources</span>${sources || '<em style="color:#555">none</em>'}</div>
      <div class="__mdt-detail-row"><span class="__mdt-detail-label">subscribers</span>${subs || '<em style="color:#555">none</em>'}</div>
      <div class="__mdt-detail-row"><span class="__mdt-detail-label">created</span>${renderFrames(n.createdAt)}</div>
    </div>`;
}

/**
 * Frames parsed during the current render pass, indexed by the `data-frame`
 * attribute written into the DOM. Rebuilt each render; click handlers read
 * from this map so we can pass structured data to `openSource`.
 */
const frameIndex = new Map<number, ParsedFrame>();

function renderFrames(stack: string): string {
  const frames = parseStackFrames(stack);
  if (frames.length === 0) {
    return '<em style="color:#555">no stack</em>';
  }
  const rows = frames.map((frame) => {
    const text = escapeHtml(frame.file ? shortenFrame(frame) : frame.raw);
    if (!frame.file) {
      return `<span class="__mdt-frame">${text}</span>`;
    }
    const key = frameIndex.size;
    frameIndex.set(key, frame);
    const title = escapeHtml(`${frame.file}:${frame.line}:${frame.column}`);
    return `<a class="__mdt-frame" data-frame="${key}" title="${title}">${text}</a>`;
  }).join('');
  return `<div class="__mdt-frames">${rows}</div>`;
}

function matchesFilter(n: DebugNodeSnapshot): boolean {
  if (!filter.query) return true;
  const q = filter.query;
  if (n.label?.toLowerCase().includes(q)) return true;
  if (n.owner?.label.toLowerCase().includes(q)) return true;
  if (String(n.id) === q) return true;
  return false;
}

function renderComponentTree(body: HTMLElement): void {
  const tree = getComponentTree();
  if (tree.length === 0) {
    body.innerHTML = '<div class="__mdt-empty">No components mounted</div>';
    return;
  }
  treeIndex.length = 0;
  body.innerHTML = tree.map((t) => renderTreeNode(t, 0)).join('');
  body.querySelectorAll<HTMLElement>('.__mdt-tree-node').forEach((el) => {
    const ref = el.dataset.ref;
    if (!ref) return;
    const entry = treeIndex[Number(ref)];
    if (!entry) return;
    el.addEventListener('mouseenter', () => highlightNode(entry.domNode));
    el.addEventListener('mouseleave', () => clearHighlight());
    el.addEventListener('click', () => {
      const el2 = entry.domNode as Element;
      console.log('[mikata:devtools] <' + entry.name + ' />', el2);
      if (el2.scrollIntoView) el2.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
}

/** Components in the rendered rows, by `data-ref`. */
const treeIndex: ComponentTreeSnapshot[] = [];
function renderTreeNode(node: ComponentTreeSnapshot, depth: number): string {
  const ref = treeIndex.push(node) - 1;
  const ownedCounts = countOwnedNodes(node.name);
  const counts = ownedCounts.signals + ownedCounts.effects > 0
    ? ` <span class="__mdt-tree-count">${ownedCounts.signals}s · ${ownedCounts.effects}fx</span>`
    : '';
  const dimmed = node.inDOM ? '' : ';opacity:0.4';
  const children = node.children.map((c) => renderTreeNode(c, depth + 1)).join('');
  return `
    <div class="__mdt-tree-node" data-ref="${ref}" style="padding-left:${depth * 16}px${dimmed}">
      <span class="__mdt-tree-name">&lt;${escapeHtml(node.name)} /&gt;</span>${counts}
      ${!node.inDOM ? '<span style="color:#666;font-size:10px">(unmounted)</span>' : ''}
    </div>
    ${children}`;
}

function countOwnedNodes(componentLabel: string): { signals: number; effects: number } {
  const graph = getGraphSnapshot();
  let signals = 0, effects = 0;
  for (const n of graph.signals) if (n.owner?.label === componentLabel) signals++;
  for (const n of graph.computeds) if (n.owner?.label === componentLabel) signals++;
  for (const n of graph.effects) if (n.owner?.label === componentLabel) effects++;
  for (const n of graph.renderEffects) if (n.owner?.label === componentLabel) effects++;
  return { signals, effects };
}

// ---------------------------------------------------------------------------
// Element highlighting + picker
// ---------------------------------------------------------------------------

function highlightNode(node: Node, label?: string): void {
  clearHighlight();
  const el = node as Element;
  if (!el || !el.getBoundingClientRect) return;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  const hl = document.createElement('div');
  hl.id = '__mikata-highlight';
  hl.style.left = `${rect.left}px`;
  hl.style.top = `${rect.top}px`;
  hl.style.width = `${rect.width}px`;
  hl.style.height = `${rect.height}px`;
  if (label) {
    const lbl = document.createElement('div');
    lbl.id = '__mikata-highlight-label';
    lbl.textContent = label;
    hl.appendChild(lbl);
  }
  hostEl?.shadowRoot!.appendChild(hl);
  highlightEl = hl;
}

function clearHighlight(): void {
  if (highlightEl && highlightEl.parentNode) {
    highlightEl.parentNode.removeChild(highlightEl);
  }
  highlightEl = null;
}

function togglePicker(btn: HTMLElement): void {
  pickerActive = !pickerActive;
  btn.classList.toggle('active', pickerActive);
  btn.textContent = pickerActive ? 'Picking…' : 'Pick';
  if (pickerActive) {
    document.addEventListener('mousemove', onPickerMove, true);
    document.addEventListener('click', onPickerClick, true);
    document.addEventListener('keydown', onPickerKey, true);
  } else {
    document.removeEventListener('mousemove', onPickerMove, true);
    document.removeEventListener('click', onPickerClick, true);
    document.removeEventListener('keydown', onPickerKey, true);
    clearHighlight();
  }
}

function onPickerMove(e: MouseEvent): void {
  const target = e.target as Element | null;
  if (!target || target === hostEl) { clearHighlight(); return; }
  const entry = findComponentForElement(target);
  if (!entry) { clearHighlight(); return; }
  highlightNode(entry.node, '<' + entry.name + ' />');
}

function onPickerClick(e: MouseEvent): void {
  const target = e.target as Element | null;
  if (target === hostEl) return;
  e.preventDefault();
  e.stopPropagation();
  const entry = findComponentForElement(target);
  if (entry) {
    console.log('[mikata:devtools] picked <' + entry.name + ' />', entry.node);
  } else {
    console.log('[mikata:devtools] no Mikata component found at', target);
  }
  const btn = overlayEl?.querySelector('#__mdt-pick') as HTMLElement;
  if (btn) togglePicker(btn);
}

function onPickerKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    const btn = overlayEl?.querySelector('#__mdt-pick') as HTMLElement;
    if (btn) togglePicker(btn);
  }
}

// ---------------------------------------------------------------------------
// Show / hide / toggle
// ---------------------------------------------------------------------------

function onWindowResize(): void {
  if (!overlayVisible || !overlayEl) return;
  clampLayout(overlayEl);
  saveLayout(overlayEl);
}

function showOverlay(): void {
  if (!overlayEl) overlayEl = createOverlay();
  document.body.appendChild(hostEl!);
  overlayVisible = true;
  // Measures the panel, so it has to be in the page.
  applyLayout(overlayEl);
  window.addEventListener('resize', onWindowResize);
  refreshContent();
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (!paused && !pressing) refreshContent();
  }, 500);
}

function hideOverlay(): void {
  // Otherwise the next click on the page would still go to the picker.
  if (pickerActive) togglePicker(overlayEl!.querySelector('#__mdt-pick') as HTMLElement);
  hostEl?.remove();
  overlayVisible = false;
  window.removeEventListener('resize', onWindowResize);
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  clearHighlight();
}

function toggleOverlay(): void {
  if (overlayVisible) hideOverlay();
  else showOverlay();
}

// ---------------------------------------------------------------------------
// Install devtools
// ---------------------------------------------------------------------------

export function installDevTools(options?: { overlay?: boolean }): void {
  if (typeof window === 'undefined') return;

  const api = createDevToolsAPI({
    show: showOverlay,
    hide: hideOverlay,
    toggle: toggleOverlay,
  });
  (window as unknown as { __MIKATA_DEVTOOLS__: MikataDevTools }).__MIKATA_DEVTOOLS__ = api;

  if (options?.overlay !== false) {
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'M') {
        e.preventDefault();
        toggleOverlay();
      }
    });
  }

  console.log(
    '%c Mikata DevTools %c Installed. Access via window.__MIKATA_DEVTOOLS__ or press Ctrl+Shift+M.',
    'background: #7ec8e3; color: #1a1a2e; font-weight: bold; padding: 2px 6px; border-radius: 3px;',
    'color: #7ec8e3;'
  );
}
