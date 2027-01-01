// Layout persistence: keep position/size across reloads and clamp back into
// view when the window shrinks (e.g. Chrome DevTools opens and pushes us off).

const LAYOUT_KEY = '__mikata_devtools_layout';
const MIN_W = 360;
const MIN_H = 300;

/** The area `right` and `bottom` count from, which leaves out the page's scrollbars. */
function viewport(): { width: number; height: number } {
  const { clientWidth, clientHeight } = document.documentElement;
  return { width: clientWidth || window.innerWidth, height: clientHeight || window.innerHeight };
}

interface StoredLayout { right: number; bottom: number; width: number; height: number }

function loadLayout(): StoredLayout | null {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p?.right !== 'number' || typeof p?.bottom !== 'number' ||
        typeof p?.width !== 'number' || typeof p?.height !== 'number') return null;
    // Never a size the user chose: earlier versions stored a collapsed panel.
    if (p.width < MIN_W || p.height < MIN_H) return null;
    return p;
  } catch { return null; }
}

export function saveLayout(el: HTMLElement): void {
  const rect = el.getBoundingClientRect();
  const view = viewport();
  const layout: StoredLayout = {
    right: Math.max(0, view.width - rect.right),
    bottom: Math.max(0, view.height - rect.bottom),
    width: rect.width,
    height: rect.height,
  };
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* quota / private mode */ }
}

export function clampLayout(el: HTMLElement): void {
  const view = viewport();
  const maxW = Math.max(MIN_W, view.width);
  const maxH = Math.max(MIN_H, view.height);
  const rect = el.getBoundingClientRect();
  const width = Math.min(rect.width, maxW);
  const height = Math.min(rect.height, maxH);
  const right = Math.min(Math.max(0, view.width - rect.right), maxW - width);
  const bottom = Math.min(Math.max(0, view.height - rect.bottom), maxH - height);
  el.style.width = `${width}px`;
  el.style.height = `${height}px`;
  el.style.right = `${right}px`;
  el.style.bottom = `${bottom}px`;
}

/** Restore the stored layout. `el` has to be in the page to be measured. */
export function applyLayout(el: HTMLElement): void {
  const stored = loadLayout();
  if (stored) {
    el.style.width = `${Math.max(MIN_W, stored.width)}px`;
    el.style.height = `${Math.max(MIN_H, stored.height)}px`;
    el.style.right = `${Math.max(0, stored.right)}px`;
    el.style.bottom = `${Math.max(0, stored.bottom)}px`;
  }
  clampLayout(el);
}

export function makeDraggable(el: HTMLElement): void {
  const header = el.querySelector('.__mdt-header') as HTMLElement;
  let isDragging = false;
  let startX = 0, startY = 0;
  let startRight = 0, startBottom = 0;

  header.addEventListener('mousedown', (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('.__mdt-btn')) return;
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = el.getBoundingClientRect();
    const view = viewport();
    startRight = view.width - rect.right;
    startBottom = view.height - rect.bottom;
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    el.style.right = `${Math.max(0, startRight - dx)}px`;
    el.style.bottom = `${Math.max(0, startBottom - dy)}px`;
  });
  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    saveLayout(el);
  });
}

export function makeResizable(el: HTMLElement): void {
  const handle = el.querySelector('.__mdt-resize') as HTMLElement;
  let resizing = false;
  let startX = 0, startY = 0, startW = 0, startH = 0;
  handle.addEventListener('mousedown', (e: MouseEvent) => {
    resizing = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = el.getBoundingClientRect();
    startW = rect.width;
    startH = rect.height;
    e.preventDefault();
    e.stopPropagation();
  });
  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!resizing) return;
    const dw = startX - e.clientX;
    const dh = startY - e.clientY;
    el.style.width = `${Math.max(MIN_W, startW + dw)}px`;
    el.style.height = `${Math.max(MIN_H, startH + dh)}px`;
  });
  document.addEventListener('mouseup', () => {
    if (!resizing) return;
    resizing = false;
    saveLayout(el);
  });
}
