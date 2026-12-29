/**
 * `<Form>` component for `@mikata/kit`.
 *
 * Renders a plain `<form method="post">` — but with JS enabled, submits
 * are intercepted and handled by `fetch()` so the page doesn't reload:
 *
 *   1. POST to the form's action URL with `Accept: application/json`
 *      and an `X-Mikata-Form: 1` header so the server adapter
 *      responds with action + loader data instead of a full page.
 *   2. Update the action + loader stores with the JSON payload —
 *      consumers of `useActionData()` / `useLoaderData()` rerender
 *      against the new values automatically.
 *   3. Follow any `redirect` the response included: via
 *      `router.navigate()` inside the app, otherwise with a full
 *      navigation.
 *
 * Without JS the browser handles the whole flow natively: it POSTs
 * to `action`, the server adapter runs the action + loaders and
 * re-renders the page HTML, the browser loads it. Either path
 * produces the same final state.
 */

import { signal, type ReadSignal } from '@mikata/reactivity';
import { stripBase, type Router } from '@mikata/router';
import { adoptElement, createContext, isHydrating, provide, inject, useEventListener } from '@mikata/runtime';
import type { ActionStore } from './action';
import type { LoaderStore } from './loader';
import { useCsrfToken, CSRF_FORM_FIELD, CSRF_HEADER } from './csrf';

export type FormMethod = 'post' | 'put' | 'patch' | 'delete';

export interface FormProps {
  /**
   * HTTP verb the form submits with. Defaults to `post`. GET is
   * intentionally excluded — GET submissions don't trigger actions,
   * and for plain navigation `<Link>` is the better tool.
   */
  method?: FormMethod;
  /**
   * Submission URL. Defaults to the current route. Relative paths
   * are resolved against the current URL the same way the browser
   * resolves them for a native `<form action="">`.
   */
  action?: string;
  /**
   * Form encoding. `application/x-www-form-urlencoded` is the default
   * and covers most forms; `multipart/form-data` is required when any
   * `<input type="file">` is present. Only affects native submits;
   * enhanced submits always send `multipart/form-data`.
   */
  encType?: 'application/x-www-form-urlencoded' | 'multipart/form-data';
  /**
   * Skip the fetch interception and let the browser submit natively.
   * Use when you explicitly want a full-page reload (the form becomes
   * a regular `<form>` element). Default: `false`.
   */
  reloadDocument?: boolean;
  /**
   * Send the CSRF token with this form: a hidden `_csrf` input, plus the
   * `X-Mikata-CSRF` header on enhanced submits. Default: `true`. Set
   * `false` only when posting to an API route, which kit does not
   * CSRF-check; page actions refuse a submit without the token (`403`).
   */
  csrf?: boolean;
  /**
   * Called before the form is submitted, with or without `reloadDocument`.
   * Invoke `event.preventDefault()` to cancel the submission entirely.
   * Useful for client-side validation.
   */
  onSubmit?: (event: SubmitEvent) => void;
  children?: Node | Node[];
  /** Extra attributes forwarded to the underlying `<form>` element. */
  [key: string]: unknown;
}

/**
 * Values kit serves to enhanced submits. Matches the shape the server
 * adapter writes when it sees `X-Mikata-Form: 1`.
 */
export interface FormSubmitResponse {
  /** Entry for the leaf route, if its `action` ran. */
  actionData?: Record<string, unknown>;
  /** One entry per matched route that had a `load` export. */
  loaderData?: Record<string, unknown>;
  /** Present when the action returned a Response with a `Location` header. */
  redirect?: { url: string; status: number };
  /** Not set by kit's adapters; read the status from the HTTP response. */
  status?: number;
}

/**
 * Context kit's `mount()` fills in before rendering. The Form component
 * pulls these out to wire up enhanced submit — the store handles are
 * the same instances `mount()` provides to the rest of the app, so an
 * update here is visible to every `useLoaderData()` / `useActionData()`
 * reader in the tree.
 */
export interface SubmissionState {
  /** `true` while an enhanced `<Form>` submission is in flight. */
  isSubmitting: ReadSignal<boolean>;
  /** HTTP method of the active submission, or `null` when idle. */
  method: ReadSignal<string | null>;
  /** Target action URL of the active submission, or `null` when idle. */
  action: ReadSignal<string | null>;
  /** Submitted `FormData` while in flight, or `null` when idle. */
  formData: ReadSignal<FormData | null>;
}

interface InternalSubmissionStore extends SubmissionState {
  start(info: { method: string; action: string; formData: FormData }): void;
  finish(): void;
}

function createSubmissionStore(): InternalSubmissionStore {
  const [isSubmitting, setIsSubmitting] = signal(false);
  const [method, setMethod] = signal<string | null>(null);
  const [action, setAction] = signal<string | null>(null);
  const [formData, setFormData] = signal<FormData | null>(null);
  return {
    isSubmitting,
    method,
    action,
    formData,
    start(info) {
      setMethod(info.method);
      setAction(info.action);
      setFormData(info.formData);
      setIsSubmitting(true);
    },
    finish() {
      setIsSubmitting(false);
      setMethod(null);
      setAction(null);
      setFormData(null);
    },
  };
}

const IDLE_SUBMISSION: SubmissionState = createSubmissionStore();

const SubmissionContext = createContext<SubmissionState>(IDLE_SUBMISSION);

/**
 * Reactive submission state for the enclosing `<Form>` (or the nearest
 * active enhanced `<Form>` under `mount()`). Safe to call outside any form
 * (returns idle signals).
 */
export function useSubmission(): SubmissionState {
  return inject(SubmissionContext);
}

/** Alias of `useSubmission()` for form-status UI components (e.g. submit buttons). */
export const useFormStatus = useSubmission;

export interface FormContextValue {
  router: Router;
  actionStore: ActionStore;
  loaderStore: LoaderStore;
  currentUrl?: () => string;
  /** @internal */
  submission?: InternalSubmissionStore;
}

export const FormContext = createContext<FormContextValue | undefined>(undefined);

/** Seed the Form context — called by kit's `mount()` internally. */
export function provideFormContext(value: FormContextValue): void {
  const submission = value.submission ?? createSubmissionStore();
  provide(FormContext, { ...value, submission });
  provide(SubmissionContext, submission);
}

/**
 * Request header kit's `<Form>` sets so the server adapter can tell a
 * JS-enhanced submit from a plain HTML POST. Exported so custom
 * adapters can branch on it.
 */
export const FORM_SUBMIT_HEADER = 'X-Mikata-Form';
const METHOD_OVERRIDE_FIELD = '_method';

const RESERVED = new Set([
  'method', 'action', 'encType', 'reloadDocument', 'onSubmit', 'children', 'csrf',
]);

// Nested adoptElement calls attach to the form or claim its existing fields.
function hiddenField(name: string, value: string): void {
  const hidden = adoptElement<HTMLInputElement>('input');
  hidden.setAttribute('type', 'hidden');
  hidden.setAttribute('name', name);
  hidden.setAttribute('value', value);
}

export function Form(props: FormProps): HTMLFormElement {
  // Pull the kit context at render time — the submit listener fires
  // asynchronously, after the reactive scope has unwound.
  const ctx = inject(FormContext);

  // Per-form reactive submission store so `useSubmission()` inside this
  // `<Form>` tracks this specific form's in-flight submission.
  const localSubmission = createSubmissionStore();
  provide(SubmissionContext, localSubmission);

  // CSRF token is also captured at render time. Both `provideCsrfToken`
  // paths (server + client) seed it outside the submit handler's scope,
  // so reading it eagerly matches how we read FormContext above.
  const csrfToken = useCsrfToken();
  const csrfEnabled = props.csrf !== false;

  const form = adoptElement<HTMLFormElement>('form', (el) => {
    const method = props.method ?? 'post';
    el.setAttribute('method', 'post');
    el.setAttribute('enctype', props.encType ?? 'application/x-www-form-urlencoded');
    if (method !== 'post') el.dataset.mikataMethod = method;
    if (props.action) el.setAttribute('action', props.action);

    // Reading a compiled children getter advances the hydration cursor.
    // Enumerate keys only and evaluate children exactly once, after hidden fields.
    for (const key of Object.keys(props)) {
      if (RESERVED.has(key)) continue;
      const value = props[key];
      if (value == null || value === false) continue;
      el.setAttribute(key, value === true ? '' : String(value));
    }

    if (csrfEnabled && csrfToken) hiddenField(CSRF_FORM_FIELD, csrfToken);
    if (method !== 'post') hiddenField(METHOD_OVERRIDE_FIELD, method);
    const children = props.children;
    if (!isHydrating()) appendChildren(el, children);
  });

  // Only enhance the submit when a live `window.fetch` is available and we
  // have a kit context to feed the submit path. On the server we're building
  // markup, not handling events; outside mount() there's nothing to update,
  // so in both cases we let the browser submit the form natively.
  const live = typeof window !== 'undefined';
  const enhanceCtx = typeof fetch === 'function' && !props.reloadDocument ? ctx : undefined;
  if (live && (enhanceCtx || props.onSubmit)) {
    const capturedCsrf = csrfEnabled ? csrfToken : undefined;
    useEventListener(form, 'submit', (event) => {
      if (event.defaultPrevented) return;
      if (props.onSubmit) {
        props.onSubmit(event as SubmitEvent);
        if (event.defaultPrevented) return;
      }
      if (!enhanceCtx) return;
      // Delegate to the enhanced submit path. It calls preventDefault()
      // itself so the browser doesn't also do a native submit.
      void enhancedSubmit(form, event as SubmitEvent, enhanceCtx, capturedCsrf, localSubmission);
    });
  }

  return form;
}

async function enhancedSubmit(
  form: HTMLFormElement,
  event: SubmitEvent,
  ctx: FormContextValue,
  csrfToken: string | undefined,
  localSubmission: InternalSubmissionStore,
): Promise<void> {
  event.preventDefault();

  const { router, actionStore, loaderStore, submission: globalSubmission } = ctx;
  const method = (form.dataset.mikataMethod || form.method || 'post').toUpperCase();
  const actionUrl = form.getAttribute('action') || ctx.currentUrl?.() || router.route().path;

  // Build the body from the form itself so it holds the same fields a
  // native submission would, including the submitter button and any
  // changes the onSubmit handler made. `fetch` always sends FormData as
  // `multipart/form-data`.
  const formData = new FormData(form, event.submitter ?? undefined);

  const info = { method, action: actionUrl, formData };
  localSubmission.start(info);
  globalSubmission?.start(info);

  try {
    // Duplicate the token onto a header as well. The server accepts
    // either, so if the hidden input was stripped by an earlier handler
    // or the form was assembled without `<Form>`'s injection path, the
    // header still carries the proof-of-same-origin.
    const submitHeaders: Record<string, string> = {
      Accept: 'application/json',
      [FORM_SUBMIT_HEADER]: '1',
    };
    if (csrfToken) submitHeaders[CSRF_HEADER] = csrfToken;

    let response: Response;
    try {
      response = await fetch(actionUrl, {
        method,
        body: formData,
        headers: submitHeaders,
      });
    } catch (err) {
      // Network/CORS failure. Surface under the current route's
      // fullPath so `useActionData()` in the form's own subtree can
      // react via its ErrorBoundary.
      const leaf = router.route().matches.at(-1);
      if (leaf) actionStore.setError(leaf.route.fullPath, err);
      return;
    }

    // Redirect-as-payload: the action returned a Response with a
    // Location header, and the adapter forwarded that into JSON
    // instead of actually redirecting (so we stay on the page until
    // the stores settle).
    let payload: FormSubmitResponse = {};
    if (response.headers.get('content-type')?.includes('application/json')) {
      try {
        payload = (await response.json()) as FormSubmitResponse;
      } catch (err) {
        if (__DEV__) {
          // eslint-disable-next-line no-console
          console.warn('[mikata/kit] Form response was not valid JSON:', err);
        }
      }
    }

    // The server hands back already-tagged entries ({ data } or { error });
    // the store's `set()` helpers would wrap them a second time, so pick
    // the right branch and pass the unwrapped payload through. A restored
    // Error instance round-trips through setError()'s serializer so the
    // stored shape matches every other error path.
    if (payload.actionData) {
      for (const [fullPath, entry] of Object.entries(payload.actionData)) {
        if (entry && typeof entry === 'object' && 'error' in entry) {
          const e = (entry as { error: { message: string; name: string } }).error;
          const err = new Error(e.message);
          err.name = e.name;
          actionStore.setError(fullPath, err);
        } else {
          actionStore.set(
            fullPath,
            (entry as { data: unknown } | undefined)?.data,
          );
        }
      }
    }
    if (payload.loaderData) {
      for (const [fullPath, entry] of Object.entries(payload.loaderData)) {
        if (entry && typeof entry === 'object' && 'error' in entry) {
          const e = (entry as { error: { message: string; name: string } }).error;
          const err = new Error(e.message);
          err.name = e.name;
          loaderStore.setError(fullPath, err);
        } else {
          loaderStore.set(
            fullPath,
            (entry as { data: unknown } | undefined)?.data,
          );
        }
      }
    }

    if (payload.redirect) {
      await followRedirect(router, payload.redirect.url);
      return;
    }

    // A failure the server didn't describe per-route — CSRF rejection (403),
    // body too large (413), a crashed render (500) — would otherwise leave
    // the form looking like nothing happened.
    const described = payload.actionData && Object.keys(payload.actionData).length > 0;
    if (!response.ok && !described) {
      const leaf = router.route().matches.at(-1);
      if (leaf) {
        actionStore.setError(
          leaf.route.fullPath,
          new Error(`Form submission failed with status ${response.status}`),
        );
      }
    }
  } finally {
    localSubmission.finish();
    globalSubmission?.finish();
  }
}

/**
 * Follow an action's redirect the way the browser would follow its
 * `Location` header on a native submit, but without a full page load when
 * the target is inside this app.
 *
 * The URL is a real URL, so under a router `base` it already carries the
 * base (`redirect('/app/thanks')`, which is also what a no-JS submit
 * needs). Strip it before `router.navigate()`, which adds it back. Targets
 * outside the app — another origin (an OAuth provider) or a same-origin
 * path outside `base` — get a real navigation; `history.pushState` can't
 * reach them.
 */
async function followRedirect(
  router: FormContextValue['router'],
  url: string,
): Promise<void> {
  const target = new URL(url, window.location.href);
  const path =
    target.origin === window.location.origin
      ? stripBase(router.base, target.pathname)
      : null;
  if (path === null) {
    window.location.assign(target.href);
    return;
  }
  await router.navigate({ path: path + target.search + target.hash });
}

function appendChildren(
  parent: HTMLElement,
  children: FormProps['children'],
): void {
  if (children == null) return;
  const list = Array.isArray(children) ? children : [children];
  // `Node` is a browser global; on the SSR server it's undefined, so fall
  // back to duck-typing on `appendChild`-accepting objects.
  const NodeCtor = typeof Node !== 'undefined' ? Node : null;
  for (const child of list) {
    if (child == null) continue;
    const isNode = NodeCtor
      ? child instanceof NodeCtor
      : typeof child === 'object' && 'nodeType' in (child as object);
    if (isNode) {
      parent.appendChild(child as Node);
    } else {
      parent.appendChild(document.createTextNode(String(child)));
    }
  }
}
