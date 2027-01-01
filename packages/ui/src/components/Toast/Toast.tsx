import { _detached, isSSR } from '@mikata/runtime';
import { createIcon, Close } from '../../internal/icons';
import { mergeClasses } from '../../utils/class-merge';
import { applyThemeToPortal } from '../../utils/get-color-scheme';
import { Loader } from '../Loader';
import type {
  ToastOptions,
  ToastUpdateOptions,
  ToastInstance,
  ToastManager,
  ToastPosition,
  ToastPromiseMessages,
} from './Toast.types';
import './Toast.css';

let toastCounter = 0;
const MAX_VISIBLE_TOASTS = 5;

interface ActiveToast {
  el: HTMLElement;
  options: ToastOptions;
  position: ToastPosition;
  timer: ReturnType<typeof setTimeout> | null;
  remaining: number;
  startedAt: number;
}

const containers = new Map<ToastPosition, HTMLElement>();
const activeToasts = new Map<string, ActiveToast>();

function getContainer(position: ToastPosition): HTMLElement {
  let container = containers.get(position);
  if (container && container.isConnected) {
    applyThemeToPortal(container);
    return container;
  }

  container = document.createElement('div');
  container.className = mergeClasses('mkt-toast-container');
  container.dataset.position = position;
  container.setAttribute('aria-live', 'polite');
  container.setAttribute('aria-relevant', 'additions');
  applyThemeToPortal(container);
  document.body.appendChild(container);
  containers.set(position, container);
  return container;
}

function renderToastBody(id: string, el: HTMLElement, options: ToastOptions): void {
  const {
    title,
    message,
    color = 'primary',
    closable = true,
    loading = false,
    action,
    icon,
    role,
  } = options;

  el.dataset.color = color;
  el.setAttribute('role', role ?? (color === 'red' ? 'alert' : 'status'));
  el.replaceChildren();

  if (loading) {
    const iconWrap = document.createElement('div');
    iconWrap.className = 'mkt-toast__icon';
    iconWrap.appendChild(_detached(() => Loader({ size: 'xs', color })));
    el.appendChild(iconWrap);
  } else if (icon) {
    const iconWrap = document.createElement('div');
    iconWrap.className = 'mkt-toast__icon';
    iconWrap.appendChild(_detached(icon));
    el.appendChild(iconWrap);
  }

  const content = document.createElement('div');
  content.className = 'mkt-toast__content';

  if (title) {
    const titleEl = document.createElement('div');
    titleEl.className = 'mkt-toast__title';
    titleEl.textContent = title;
    content.appendChild(titleEl);
  }

  const messageEl = document.createElement('div');
  messageEl.className = 'mkt-toast__message';
  messageEl.textContent = message;
  content.appendChild(messageEl);

  el.appendChild(content);

  if (action) {
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'mkt-toast__action';
    actionBtn.textContent = action.label;
    actionBtn.addEventListener('click', () => {
      action.onClick();
      closeToast(id);
    });
    el.appendChild(actionBtn);
  }

  if (closable) {
    const closeBtn = document.createElement('button');
    closeBtn.className = 'mkt-toast__close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.appendChild(createIcon(Close, { strokeWidth: 1.5 }));
    closeBtn.addEventListener('click', () => closeToast(id));
    el.appendChild(closeBtn);
  }
}

function armTimer(id: string, entry: ActiveToast, delay: number): void {
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  entry.remaining = delay;
  if (delay > 0) {
    entry.startedAt = Date.now();
    entry.timer = setTimeout(() => closeToast(id), delay);
  }
}

function closeToast(id: string): void {
  const entry = activeToasts.get(id);
  if (!entry) return;

  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  entry.el.classList.add('mkt-toast--exiting');

  setTimeout(() => {
    entry.el.remove();
    activeToasts.delete(id);

    const container = containers.get(entry.position);
    if (container && container.children.length === 0) {
      container.remove();
      containers.delete(entry.position);
    }
  }, 200);
}

function updateToast(id: string, patch: ToastUpdateOptions): void {
  const entry = activeToasts.get(id);
  if (!entry) return;

  entry.options = { ...entry.options, ...patch };
  renderToastBody(id, entry.el, entry.options);

  if (patch.duration !== undefined) {
    armTimer(id, entry, patch.duration);
  }
}

function showToast(options: ToastOptions): ToastInstance {
  const id = `mkt-toast-${++toastCounter}`;
  if (isSSR() || typeof document === 'undefined' || !document.body) {
    return { id, close: () => {}, update: () => {} };
  }

  const position = options.position ?? 'top-right';
  const duration = options.duration ?? 5000;
  const pauseOnHover = options.pauseOnHover ?? true;

  const container = getContainer(position);

  // Enforce stack limit by dismissing the oldest toast in this position
  const samePosIds = Array.from(activeToasts.entries())
    .filter(([, item]) => item.position === position)
    .map(([key]) => key);
  if (samePosIds.length >= MAX_VISIBLE_TOASTS) {
    closeToast(samePosIds[0]);
  }

  const el = document.createElement('div');
  el.className = 'mkt-toast';
  el.id = id;
  renderToastBody(id, el, options);

  if (position.startsWith('top')) {
    container.appendChild(el);
  } else {
    container.insertBefore(el, container.firstChild);
  }

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      el.classList.add('mkt-toast--entering');
    });
  } else {
    el.classList.add('mkt-toast--entering');
  }

  const entry: ActiveToast = {
    el,
    options,
    position,
    timer: null,
    remaining: duration,
    startedAt: Date.now(),
  };

  if (pauseOnHover) {
    const pause = () => {
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
        entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.startedAt));
      }
    };
    const resume = () => {
      if (!entry.timer && entry.remaining > 0) {
        armTimer(id, entry, entry.remaining);
      }
    };
    el.addEventListener('mouseenter', pause);
    el.addEventListener('mouseleave', resume);
    el.addEventListener('focusin', pause);
    el.addEventListener('focusout', resume);
  }

  armTimer(id, entry, duration);
  activeToasts.set(id, entry);

  return {
    id,
    close: () => closeToast(id),
    update: (patch) => updateToast(id, patch),
  };
}

function normalizeToastInput(input: string | ToastOptions): ToastOptions {
  return typeof input === 'string' ? { message: input } : input;
}

export const toast: ToastManager = {
  show: showToast,
  update: updateToast,

  promise<T>(
    promise: Promise<T>,
    messages: ToastPromiseMessages<T>,
    baseOptions: Partial<ToastOptions> = {},
  ): Promise<T> {
    const loadingOpts = normalizeToastInput(messages.loading);
    const instance = showToast({
      ...baseOptions,
      ...loadingOpts,
      loading: true,
      duration: 0,
    });

    promise.then(
      (value) => {
        const raw = typeof messages.success === 'function' ? messages.success(value) : messages.success;
        const okOpts = normalizeToastInput(raw);
        instance.update({
          ...baseOptions,
          color: 'green',
          duration: baseOptions.duration ?? 5000,
          ...okOpts,
          loading: false,
        });
      },
      (err) => {
        const raw = typeof messages.error === 'function' ? messages.error(err) : messages.error;
        const errOpts = normalizeToastInput(raw);
        instance.update({
          ...baseOptions,
          color: 'red',
          role: 'alert',
          duration: baseOptions.duration ?? 5000,
          ...errOpts,
          loading: false,
        });
      },
    );

    return promise;
  },

  success(message, options = {}) {
    return showToast({ ...options, message, color: 'green' });
  },

  error(message, options = {}) {
    return showToast({ ...options, message, color: 'red', role: 'alert' });
  },

  warning(message, options = {}) {
    return showToast({ ...options, message, color: 'yellow' });
  },

  info(message, options = {}) {
    return showToast({ ...options, message, color: 'blue' });
  },

  closeAll() {
    for (const id of Array.from(activeToasts.keys())) {
      closeToast(id);
    }
  },
};
