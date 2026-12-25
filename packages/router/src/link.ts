/**
 * Link component - declarative navigation with active state.
 */

import { computed, renderEffect, suppressLeakTracking, onCleanup } from '@mikata/reactivity';
import { adoptElement, inject, _insert } from '@mikata/runtime';
import { RouterContext } from './outlet';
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

/**
 * Navigation link component.
 * Renders an <a> element with click interception, active class,
 * and optional preloading.
 *
 * Usage:
 *   Link({ to: '/about', class: 'nav-link', activeClass: 'active' })
 */
export function Link(props: LinkProps): Node {
  const { router } = inject(RouterContext);
  const {
    to,
    replace = false,
    class: className,
    activeClass = 'active',
    exactActiveClass,
    preload,
    children,
    ...rest
  } = props;

  return adoptElement<HTMLAnchorElement>('a', (el) => {
    const target = computed(() => router.resolve(to));
    const href = () => target().href;

    // Keep href in sync
    renderEffect(() => {
      const value = href();
      if (!isSafeHref(value)) {
        if (__DEV__) {
          console.warn(
            `[mikata/router] <Link to="${value}"> uses an unsafe URL scheme. ` +
            'javascript:, data:, and similar schemes can execute arbitrary code when clicked.',
          );
        }
        el.setAttribute('href', '#');
        return;
      }
      el.setAttribute('href', value);
    });

    const logicalTarget = computed(() => target().pathname.replace(/\/+$/, '') || '/');
    const current = computed(() => router.path().replace(/\/+$/, '') || '/');
    const isExactActive = computed(() => !target().external && current() === logicalTarget());
    const isActive = computed(() => isExactActive() || current().startsWith(logicalTarget() + '/'));

    // Apply classes
    renderEffect(() => {
      const classes: string[] = [];
      if (className) classes.push(className);
      if (isActive() && activeClass) classes.push(activeClass);
      if (isExactActive() && exactActiveClass) classes.push(exactActiveClass);
      el.className = classes.join(' ');
    });

    // `aria-current="page"` on the exact-match anchor. Screen readers
    // announce it and CSS can target `a[aria-current='page']` without a
    // per-app active-class convention. Removed (not set to `false`) when
    // inactive — the attribute's absence is the "not current" state.
    renderEffect(() => {
      if (isExactActive()) {
        el.setAttribute('aria-current', 'page');
      } else {
        el.removeAttribute('aria-current');
      }
    });

    // Click handler - intercept navigation. Listener is bound to the
    // `<a>` we're about to return, so it GCs with the element when the
    // link is removed from the DOM. `suppressLeakTracking` keeps the
    // dev-mode detector from blaming this on a containing renderEffect
    // (a parent `_insert` accessor frame, for instance).
    suppressLeakTracking(() => {
      // Forward additional attributes/events before the router's own click
      // handler, so user handlers can call preventDefault() to opt out.
      for (const [key, value] of Object.entries(rest)) {
        if (isEventProp(key)) {
          if (typeof value === 'function') {
            el.addEventListener(eventNameForProp(key), value as EventListener);
          }
        } else if (key === 'download' && value === true) {
          el.setAttribute('download', '');
        } else if (typeof value === 'string' && shouldForwardStringAttribute(key)) {
          el.setAttribute(key, value);
        }
      }

      el.addEventListener('click', (e: MouseEvent) => {
        // Allow normal behavior for modified clicks
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        if (e.defaultPrevented) return;
        if (!isSafeHref(href())) {
          e.preventDefault();
          return;
        }
        if (target().external || (typeof to === 'string' && to.startsWith('#'))) return;
        if (el.hasAttribute('download') || (el.target && el.target !== '_self')) return;
        e.preventDefault();
        router.navigate(to, { replace });
      });

      const preloadTarget = (): void => {
        // Failed speculative imports are retried on real navigation.
        void router.preload(to).catch(() => {});
      };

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

    if (children !== undefined) {
      _insert(el as HTMLElement, children as never);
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
