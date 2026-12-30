/**
 * Link component - declarative navigation with active state.
 */

import {
  computed,
  renderEffect,
  suppressLeakTracking,
  onCleanup,
  type ReadSignal,
} from '@mikata/reactivity';
import { adoptElement, inject, splitProps, _insert } from '@mikata/runtime';
import { RouterContext } from './outlet';
import { getActivePathMatcher, normalizeLogicalPath } from './router';
import type { NavigateTarget } from './types';

// Schemes we consider safe on <a href>. Anything else (javascript:, data:,
// vbscript:, file:, etc.) is replaced with `#` and its click cancelled; dev
// builds also warn.
const SAFE_SCHEME = /^(https?:|mailto:|tel:|ftp:|sms:|#|\/|\?|[^:]*$)/i;

export interface LinkProps {
  to: string | NavigateTarget;
  replace?: boolean;
  class?: string;
  activeClass?: string;
  exactActiveClass?: string;
  preload?: boolean | 'hover' | 'visible';
  /**
   * Forwarded to the <a> element: string attributes, `onX` handlers and
   * `download: true`. Other non-string values are ignored.
   */
  [key: string]: unknown;
}

const LINK_KEYS = [
  'to',
  'replace',
  'class',
  'activeClass',
  'exactActiveClass',
  'preload',
  'children',
] as const;

/**
 * Navigation link component.
 * Renders an <a> element with click interception, reactive props, active
 * class, and optional preloading.
 *
 * Usage:
 *   <Link to="/about" class="nav-link" activeClass="active">About</Link>
 */
export function Link(props: LinkProps): Node {
  const { router } = inject(RouterContext);
  const [local, rest] = splitProps(props, LINK_KEYS);

  const matcher = getActivePathMatcher(router);

  return adoptElement<HTMLAnchorElement>('a', (el) => {
    const target = computed(() => router.resolve(local.to));
    const href = () => target().href;

    // Keep href in sync reactively when `props.to` or router base changes
    let prevHref: string | undefined;
    renderEffect(() => {
      const value = href();
      if (!isSafeHref(value)) {
        if (__DEV__) {
          console.warn(
            `[mikata/router] <Link to="${value}"> uses an unsafe URL scheme. ` +
            'javascript:, data:, and similar schemes can execute arbitrary code when clicked.',
          );
        }
        if (prevHref !== '#') {
          prevHref = '#';
          el.setAttribute('href', '#');
        }
        return;
      }
      if (prevHref !== value) {
        prevHref = value;
        el.setAttribute('href', value);
      }
    });

    // Subscribe via the router-level active-path selector so navigations only
    // re-run links whose exact or prefix match status actually changed.
    let trackedPrefixKey: string | null = null;
    let trackedPrefixSignal: ReadSignal<boolean> | null = null;
    onCleanup(() => {
      if (trackedPrefixKey !== null) {
        matcher.releasePrefix(trackedPrefixKey);
        trackedPrefixKey = null;
        trackedPrefixSignal = null;
      }
    });

    let prevClass: string | undefined;
    let prevExact: boolean | undefined;
    renderEffect(() => {
      const resolved = target();
      let exact = false;
      let active = false;
      if (!resolved.external) {
        const key = normalizeLogicalPath(resolved.pathname);
        exact = matcher.isExact(key);
        if (exact) {
          active = true;
        } else {
          if (trackedPrefixKey !== key) {
            if (trackedPrefixKey !== null) matcher.releasePrefix(trackedPrefixKey);
            trackedPrefixKey = key;
            trackedPrefixSignal = matcher.acquirePrefix(key);
          }
          active = trackedPrefixSignal!();
        }
      }

      const className = local.class;
      const activeClass = local.activeClass !== undefined ? local.activeClass : 'active';
      const exactActiveClass = local.exactActiveClass;
      let nextClass = className || '';
      if (active && activeClass) {
        nextClass = nextClass ? `${nextClass} ${activeClass}` : activeClass;
      }
      if (exact && exactActiveClass) {
        nextClass = nextClass ? `${nextClass} ${exactActiveClass}` : exactActiveClass;
      }
      if (prevClass !== nextClass) {
        prevClass = nextClass;
        el.className = nextClass;
      }

      // `aria-current="page"` on the exact-match anchor. Screen readers
      // announce it and CSS can target `a[aria-current='page']` without a
      // per-app active-class convention. Removed (not set to `false`) when
      // inactive — the attribute's absence is the "not current" state.
      if (prevExact !== exact) {
        prevExact = exact;
        if (exact) {
          el.setAttribute('aria-current', 'page');
        } else {
          el.removeAttribute('aria-current');
        }
      }
    });

    // Forward additional attributes/events reactively before the router's
    // click handler, so user onClick handlers can call preventDefault().
    const attachedEvents = new Map<string, EventListener>();
    const appliedAttrs = new Set<string>();
    const restKeys = Object.keys(rest);
    if (restKeys.length > 0) {
      renderEffect(() => {
        const seenAttrs = new Set<string>();
        suppressLeakTracking(() => {
          for (const key of restKeys) {
            const value = rest[key];
            if (isEventProp(key)) {
              const eventName = eventNameForProp(key);
              const prev = attachedEvents.get(eventName);
              if (prev === value) continue;
              if (prev) el.removeEventListener(eventName, prev);
              if (typeof value === 'function') {
                el.addEventListener(eventName, value as EventListener);
                attachedEvents.set(eventName, value as EventListener);
              } else {
                attachedEvents.delete(eventName);
              }
            } else if (key === 'download') {
              if (value === true) {
                el.setAttribute('download', '');
                seenAttrs.add('download');
                appliedAttrs.add('download');
              } else if (typeof value === 'string') {
                el.setAttribute('download', value);
                seenAttrs.add('download');
                appliedAttrs.add('download');
              }
            } else if (typeof value === 'string' && shouldForwardStringAttribute(key)) {
              el.setAttribute(key, value);
              seenAttrs.add(key);
              appliedAttrs.add(key);
            }
          }
          for (const attr of appliedAttrs) {
            if (!seenAttrs.has(attr)) {
              el.removeAttribute(attr);
              appliedAttrs.delete(attr);
            }
          }
        });
      });
    }

    // Click handler - intercept navigation. Listener is bound to the
    // `<a>` we're about to return, so it GCs with the element when the
    // link is removed from the DOM.
    suppressLeakTracking(() => {
      el.addEventListener('click', (e: MouseEvent) => {
        // Allow normal behavior for modified clicks
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        if (e.defaultPrevented) return;
        if (!isSafeHref(href())) {
          e.preventDefault();
          return;
        }
        const to = local.to;
        if (target().external || (typeof to === 'string' && to.startsWith('#'))) return;
        if (el.hasAttribute('download') || (el.target && el.target !== '_self')) return;
        e.preventDefault();
        void router.navigate(to, { replace: local.replace ?? false });
      });

      const preloadTarget = (): void => {
        // Failed speculative imports are retried on real navigation.
        void router.preload(local.to).catch(() => {});
      };

      const preload = local.preload;
      if (preload === true || preload === 'hover') {
        el.addEventListener('mouseenter', preloadTarget, { once: true });
        el.addEventListener('focus', preloadTarget, { once: true });
      } else if (preload === 'visible' && typeof IntersectionObserver !== 'undefined') {
        const observer = new IntersectionObserver((entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          preloadTarget();
        });
        observer.observe(el);
        onCleanup(() => observer.disconnect());
      }
    });

    if ('children' in local) {
      const children = local.children;
      if (children !== undefined) {
        _insert(el as HTMLElement, children as never);
      }
    }
  });
}

function isSafeHref(value: string): boolean {
  return SAFE_SCHEME.test(value);
}

function isEventProp(key: string): boolean {
  return /^on[A-Z]/.test(key);
}

function shouldForwardStringAttribute(key: string): boolean {
  const normalized = key.toLowerCase();
  return normalized !== 'href' && !normalized.startsWith('on');
}

function eventNameForProp(key: string): string {
  return key.slice(2).toLowerCase();
}
