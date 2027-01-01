/**
 * Server-side rendering for Mikata.
 *
 * `renderToString()` installs a minimal DOM shim on `globalThis.document`,
 * runs a component tree once inside a reactive scope, waits for any
 * `createQuery(...)` in-flight fetches to settle, serialises the result to
 * HTML, and tears everything down.
 *
 * The same `@mikata/runtime` module that runs on the client runs here —
 * we shim the DOM rather than ship a second compiled backend — so there
 * are no dual-tree divergence bugs by construction.
 */

import { createScope, flushSync, getCurrentScope, untrack, type ReadSignal } from '@mikata/reactivity';
import { _setSSR, _setSSRStore, hydrate, isSSR as getSSR } from '@mikata/runtime';
import {
  beginCollect,
  endCollect,
  collectAll,
  createSSRRegistry,
  hasPendingSSRQueries,
  _setSSRRegistryStore,
  type SSRQueryRegistry,
} from '@mikata/store';
import {
  DOCUMENT_FRAGMENT_NODE,
  installShim,
  type SNode,
  type SElement,
} from './dom-shim';
import { isInSvg, serializeNode, renderStateScript, escapeText } from './serialize';
import { _isSSRHtml, withoutSlotMarks, type _SSRHtml } from './ssr-helpers';

// ---------------------------------------------------------------------------
// Per-request SSR context (AsyncLocalStorage when available)
// ---------------------------------------------------------------------------

interface SSRAsyncContext {
  ssr: boolean;
  registry: SSRQueryRegistry | null;
}

interface AsyncLocalStorageLike<T> {
  getStore(): T | undefined;
  run<R>(store: T, fn: () => R): R;
}

let alsPromise: Promise<AsyncLocalStorageLike<SSRAsyncContext> | null> | null = null;
let alsInstance: AsyncLocalStorageLike<SSRAsyncContext> | null | undefined = undefined;

async function getSSRAsyncStorage(): Promise<AsyncLocalStorageLike<SSRAsyncContext> | null> {
  if (alsInstance !== undefined) return alsInstance;
  if (!alsPromise) {
    alsPromise = (async () => {
      try {
        const modName = 'node:async_hooks';
        const mod = (await import(/* @vite-ignore */ modName)) as {
          AsyncLocalStorage?: new <T>() => AsyncLocalStorageLike<T>;
        };
        if (typeof mod.AsyncLocalStorage === 'function') {
          const store = new mod.AsyncLocalStorage<SSRAsyncContext>();
          _setSSRStore(() => store.getStore()?.ssr);
          _setSSRRegistryStore(() => store.getStore()?.registry);
          alsInstance = store;
          return store;
        }
      } catch {
        // Non-Node runtime without async_hooks: fall back to render lock.
      }
      alsInstance = null;
      return null;
    })();
  }
  return alsPromise;
}

export interface RenderToStringOptions {
  /**
   * Name of the global the state payload is assigned to. Default
   * `__MIKATA_STATE__`. Change if the consuming app already uses that name,
   * and call `setHydrationGlobal()` from `@mikata/store` with the same name
   * on the client so queries find the payload.
   */
  stateGlobal?: string;
  /**
   * Skip waiting on `createQuery(...)` calls. Use for pages that don't need
   * data hydration — faster, and the HTML contains query-loading states.
   * Default: `false`.
   */
  skipQueryCollection?: boolean;
  /**
   * After serialising, re-parse the HTML and run `hydrate()` against it
   * with the same component factory. Any thrown error is re-raised with
   * the offending HTML attached so prerender can surface it with the URL.
   *
   * Catches SSR output whose sibling counts differ from the template, which
   * would send the client's compiled index-based navigation to the wrong
   * node. Opt-in because it doubles the render cost; `@mikata/kit`'s
   * prerender flips it on by default.
   */
  verifyHydration?: boolean;
}

export interface RenderToStringResult {
  /** Fully-serialised HTML for the component subtree. */
  html: string;
  /**
   * `<script>window.__MIKATA_STATE__ = {...}</script>` — safe to inline
   * in the page shell. Empty string if no queries were collected.
   */
  stateScript: string;
  /** The raw collected query payload (useful for custom embedding). */
  state: Record<string, unknown>;
}

export interface RenderToStreamOptions {
  /** Name of the global for the hydration state payload. Default: `__MIKATA_STATE__`. */
  stateGlobal?: string;
  /** Skip awaiting `createQuery(...)` calls and close after the shell chunk. */
  skipQueryCollection?: boolean;
  /** Called immediately after the synchronous shell chunk is enqueued. */
  onShellReady?: () => void;
  /** Called once all async queries and replacement chunks have been flushed. */
  onAllReady?: () => void;
  /** Called when an error occurs during streaming. */
  onError?: (error: unknown) => void;
}

/**
 * Render a compiled string-only server emitter.
 *
 * This is the fast path for compiler output that already writes escaped HTML
 * strings and does not need the DOM shim, query collection, hydration
 * verification, or reactive cleanup. `isSSR()` is still true while the
 * callback runs so shared code can branch consistently.
 */
export function renderToStaticString(
  component: () => string | _SSRHtml,
): RenderToStringResult {
  const previousSSR = getSSR();
  _setSSR(true);
  try {
    const result = withoutSlotMarks(component);
    return {
      html: typeof result === 'string' ? result : _isSSRHtml(result) ? result.t : String(result ?? ''),
      stateScript: '',
      state: {},
    };
  } finally {
    _setSSR(previousSSR);
  }
}

let renderQueue: Promise<void> = Promise.resolve();

/**
 * Run `fn` once every earlier locked render has finished. Used as the
 * fallback serializer when `AsyncLocalStorage` is unavailable.
 */
export async function runWithRenderLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const prior = renderQueue;
  let release!: () => void;
  renderQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prior;
  try {
    return await fn();
  } finally {
    release();
  }
}

/**
 * Render a Mikata component tree to an HTML string + state payload.
 *
 * When `AsyncLocalStorage` is available (Node / WinterCG with async_hooks),
 * concurrent renders run in parallel without holding a global lock across
 * async `createQuery` I/O. Otherwise falls back to `runWithRenderLock()`.
 */
export async function renderToString(
  component: () => unknown,
  options: RenderToStringOptions = {},
): Promise<RenderToStringResult> {
  const als = await getSSRAsyncStorage();
  if (als) {
    const ctx: SSRAsyncContext = {
      ssr: true,
      registry: options.skipQueryCollection ? null : createSSRRegistry(),
    };
    return await als.run(ctx, () => renderToStringWithContext(component, options, ctx));
  }
  return await runWithRenderLock(() => renderToStringUnlocked(component, options));
}

async function renderToStringWithContext(
  component: () => unknown,
  options: RenderToStringOptions,
  ctx: SSRAsyncContext,
): Promise<RenderToStringResult> {
  const shim = installShim();
  let root: SNode | null = null;
  let host: SElement | null = null;
  let html: string | null = null;
  let scopeDispose: (() => void) | null = null;
  try {
    const scope = createScope(() => {
      const result = component() as unknown;
      if (typeof result === 'string') {
        html = escapeText(result);
      } else if (_isSSRHtml(result)) {
        html = result.t;
      } else {
        root = coerceToNode(result);
        if (root) {
          host = shim.document.createElement('div') as unknown as SElement;
          host.appendChild(root);
        }
      }
    });
    scopeDispose = () => scope.dispose();
    flushSync();

    let state: Record<string, unknown> = {};
    if (!options.skipQueryCollection) {
      state = await collectAll();
      flushSync();
    }

    html ??= host ? serializeChildren(host) : '';
    const stateScript = Object.keys(state).length > 0
      ? renderStateScript(state, options.stateGlobal ?? '__MIKATA_STATE__')
      : '';

    if (options.verifyHydration && html) {
      if (scopeDispose) {
        scopeDispose();
        scopeDispose = null;
      }
      ctx.ssr = false;
      try {
        verifyHydrate(html, component);
      } finally {
        ctx.ssr = true;
      }
    }

    return { html, stateScript, state };
  } finally {
    if (scopeDispose) scopeDispose();
    ctx.registry = null;
    ctx.ssr = false;
    shim.restore();
  }
}

async function renderToStringUnlocked(
  component: () => unknown,
  options: RenderToStringOptions,
): Promise<RenderToStringResult> {
  const shim = installShim();
  _setSSR(true);
  if (!options.skipQueryCollection) beginCollect();

  let root: SNode | null = null;
  let host: SElement | null = null;
  let html: string | null = null;
  let scopeDispose: (() => void) | null = null;
  try {
    const scope = createScope(() => {
      const result = component() as unknown;
      if (typeof result === 'string') {
        html = escapeText(result);
      } else if (_isSSRHtml(result)) {
        html = result.t;
      } else {
        root = coerceToNode(result);
        if (root) {
          host = shim.document.createElement('div') as unknown as SElement;
          host.appendChild(root);
        }
      }
    });
    scopeDispose = () => scope.dispose();

    flushSync();

    let state: Record<string, unknown> = {};
    if (!options.skipQueryCollection) {
      state = await collectAll();
      flushSync();
    }

    html ??= host ? serializeChildren(host) : '';
    const stateScript = Object.keys(state).length > 0
      ? renderStateScript(state, options.stateGlobal ?? '__MIKATA_STATE__')
      : '';

    if (options.verifyHydration && html) {
      if (scopeDispose) {
        scopeDispose();
        scopeDispose = null;
      }
      _setSSR(false);
      try {
        verifyHydrate(html, component);
      } finally {
        _setSSR(true);
      }
    }

    return { html, stateScript, state };
  } finally {
    if (scopeDispose) scopeDispose();
    if (!options.skipQueryCollection) endCollect();
    _setSSR(false);
    shim.restore();
  }
}

let nextStreamId = 1;

const SSR_STREAM_COLLECTOR_KEY: symbol = Symbol.for('mikata:ssr-stream-collector');

interface StreamBoundary {
  slotId: string;
  tmplId: string;
  wrapper: SNode;
  getChildNode: () => unknown;
  ready: ReadSignal<boolean>;
  flushed: boolean;
}

/** The `Suspense` boundaries of a stream that were still pending when it started. */
class StreamBoundaries {
  private list: StreamBoundary[] = [];

  get size(): number {
    return this.list.length;
  }

  add(boundary: StreamBoundary): void {
    this.list.push(boundary);
  }

  /**
   * HTML that puts the children of those that are ready, or of `all`, in the
   * page. One in the children of another has no place there before these do.
   */
  flush(all: boolean): string {
    let chunk = '';
    for (;;) {
      const next = this.list.find((b) => !b.flushed && (all || untrack(b.ready)) && !this.isInPending(b));
      if (!next) return chunk;
      const { wrapper, slotId, tmplId } = next;
      const node = this.take(next, all);
      // Without a parent, what it was in is gone by now.
      if (!node || !wrapper.parentNode) continue;
      // Like in the page. It depends on what it, and any in it that is still
      // pending, goes into whether slots can be elements.
      const isSvg = isInSvg(wrapper);
      wrapper.parentNode.replaceChild(node, wrapper);
      chunk += buildSwapScript(slotId, tmplId, serializeNode(node), isSvg);
    }
  }

  private isInPending({ wrapper }: StreamBoundary): boolean {
    const root = rootOf(wrapper);
    return this.list.some((b) => {
      const child = b.flushed || b.wrapper === wrapper ? null : coerceToNode(b.getChildNode());
      return child !== null && rootOf(child) === root;
    });
  }

  /** The children of `boundary`, with those of the ones in it that can go along. */
  private take(boundary: StreamBoundary, all: boolean): SNode | null {
    boundary.flushed = true;
    let node = coerceToNode(boundary.getChildNode());
    if (!node) return null;
    // Content that came later is in front of its marker. Like all that has
    // several nodes, it goes in a slot.
    const group = node.parentNode;
    if (group?.nodeType === DOCUMENT_FRAGMENT_NODE && group.childNodes.length > 1) {
      const slot = document.createElement('mkt-slot');
      slot.setAttribute('style', 'display:contents');
      slot.appendChild(group as unknown as Node);
      node = slot as unknown as SNode;
    }
    for (const inner of this.list) {
      const { wrapper } = inner;
      if (inner.flushed || !(all || untrack(inner.ready)) || rootOf(wrapper) !== rootOf(node)) continue;
      const content = this.take(inner, all);
      if (!content) continue;
      if (wrapper === node) node = content;
      else (wrapper.parentNode as SElement).replaceChild(content, wrapper);
    }
    node._takeOwners(boundary.wrapper);
    return node;
  }
}

function rootOf(node: SNode): SNode {
  while (node.parentNode) node = node.parentNode;
  return node;
}

/** `html` takes the place of the fallback, which is in the element with `slotId`. */
function buildSwapScript(slotId: string, tmplId: string, html: string, isSvg: boolean): string {
  return (
    `<template id="${tmplId}">${isSvg ? `<svg>${html}</svg>` : html}</template>` +
    `<script>(function(){` +
    `var s=document.getElementById(${JSON.stringify(slotId)}),` +
    `t=document.getElementById(${JSON.stringify(tmplId)});` +
    // Where a `<div>` can't be, there is an empty element on each side instead.
    `var e=document.getElementById(${JSON.stringify(`${slotId}_end`)});` +
    `if(s&&t){${html.startsWith('<!--mkt-slot') ? `s.parentNode.setAttribute('data-mkt-slots','');` : ''}if(e){while(s.nextSibling!==e)s.nextSibling.remove();e.remove();}` +
    `s.replaceWith(${isSvg ? '...t.content.firstChild.childNodes' : 't.content'});t.remove();}` +
    `var c=document.currentScript;if(c)c.remove();` +
    `})();</script>`
  );
}

/**
 * Stream a Mikata component tree as UTF-8 HTML chunks via a Web `ReadableStream`.
 *
 * The synchronous shell (including `<Suspense>` fallbacks) is enqueued as the
 * first chunk immediately. When `<Suspense>` boundaries are present, each
 * boundary streams out-of-order as soon as its own queries settle, leaving the
 * static page shell untouched. For non-Suspense async queries, a follow-up
 * `<template>` + inline swap `<script>` replaces the root shell in-place once
 * queries finish. Both modes leave zero wrapper nodes behind so client
 * `hydrate()` matches the final DOM.
 */
export function renderToStream(
  component: () => unknown,
  options: RenderToStreamOptions = {},
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const streamId = nextStreamId++;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const execute = async (ctx?: SSRAsyncContext): Promise<void> => {
        const shim = installShim();
        if (!ctx) {
          _setSSR(true);
          if (!options.skipQueryCollection) beginCollect();
        }
        let host: SElement | null = null;
        let staticHtml: string | null = null;
        let scopeDispose: (() => void) | null = null;
        const boundaries = new StreamBoundaries();
        let boundarySeq = 0;

        try {
          const scope = createScope(() => {
            if (!options.skipQueryCollection) {
              getCurrentScope()!.setContext(SSR_STREAM_COLLECTOR_KEY, {
                registerBoundary(
                  fallbackNode: unknown,
                  getChildNode: () => unknown,
                  ready: ReadSignal<boolean>,
                ) {
                  const seq = ++boundarySeq;
                  const slotId = `__mkt_s_${streamId}_${seq}`;
                  const tmplId = `__mkt_t_${streamId}_${seq}`;
                  const wrapper = shim.document.createElement('div');
                  wrapper.setAttribute('id', slotId);
                  wrapper.setAttribute('style', 'display:contents');
                  (wrapper as unknown as SNode)._role = 'streamed';
                  const fb = coerceToNode(fallbackNode);
                  if (fb) wrapper.appendChild(fb);
                  boundaries.add({
                    slotId,
                    tmplId,
                    wrapper: wrapper as unknown as SNode,
                    getChildNode,
                    ready,
                    flushed: false,
                  });
                  return wrapper;
                },
              });
            }
            const result = component() as unknown;
            if (typeof result === 'string') {
              staticHtml = escapeText(result);
            } else if (_isSSRHtml(result)) {
              staticHtml = result.t;
            } else {
              const root = coerceToNode(result);
              if (root) {
                host = shim.document.createElement('div') as unknown as SElement;
                host.appendChild(root);
              }
            }
          });
          scopeDispose = () => scope.dispose();
          flushSync();

          const shellHtml = staticHtml ?? (host ? serializeChildren(host) : '');
          const hasAsync = !options.skipQueryCollection && hasPendingSSRQueries();

          if (!hasAsync) {
            controller.enqueue(encoder.encode(shellHtml));
            options.onShellReady?.();
            options.onAllReady?.();
            controller.close();
            return;
          }

          if (boundaries.size > 0) {
            // Per-<Suspense> streaming: only each pending boundary is wrapped
            // in its own replaceable slot; static shell markup streams unwrapped.
            controller.enqueue(encoder.encode(shellHtml));
            options.onShellReady?.();

            const state = await collectAll(10, (remaining) => {
              flushSync();
              // When other queries are still in flight, stream any newly-ready
              // Suspense boundaries immediately (out-of-order streaming).
              // When remaining === 0, coalesce the final boundary with stateScript.
              if (remaining > 0) {
                const readyChunk = boundaries.flush(false);
                if (readyChunk) {
                  controller.enqueue(encoder.encode(readyChunk));
                }
              }
            });
            flushSync();

            // Flush any remaining boundaries (including any whose query rejected)
            // together with the hydration state script.
            let finalChunk = boundaries.flush(true);
            const stateScript = Object.keys(state).length > 0
              ? renderStateScript(state, options.stateGlobal ?? '__MIKATA_STATE__')
              : '';
            finalChunk += stateScript;

            if (finalChunk) {
              controller.enqueue(encoder.encode(finalChunk));
            }
            options.onAllReady?.();
            controller.close();
            return;
          }

          // Fallback for async queries without <Suspense>: wrap the whole shell
          // and replace once all queries settle.
          const slotId = `__mkt_s_${streamId}`;
          const tmplId = `__mkt_t_${streamId}`;
          controller.enqueue(
            encoder.encode(`<div id="${slotId}" style="display:contents">${shellHtml}</div>`),
          );
          options.onShellReady?.();

          const state = await collectAll();
          flushSync();

          const resolvedHtml = staticHtml ?? (host ? serializeChildren(host) : '');
          const stateScript = Object.keys(state).length > 0
            ? renderStateScript(state, options.stateGlobal ?? '__MIKATA_STATE__')
            : '';

          const swapChunk = buildSwapScript(slotId, tmplId, resolvedHtml, false) + stateScript;
          controller.enqueue(encoder.encode(swapChunk));
          options.onAllReady?.();
          controller.close();
        } catch (err) {
          options.onError?.(err);
          controller.error(err);
        } finally {
          if (scopeDispose) scopeDispose();
          if (ctx) {
            ctx.registry = null;
            ctx.ssr = false;
          } else {
            if (!options.skipQueryCollection) endCollect();
            _setSSR(false);
          }
          shim.restore();
        }
      };

      const als = await getSSRAsyncStorage();
      if (als) {
        const ctx: SSRAsyncContext = {
          ssr: true,
          registry: options.skipQueryCollection ? null : createSSRRegistry(),
        };
        await als.run(ctx, () => execute(ctx));
      } else {
        await runWithRenderLock(() => execute());
      }
    },
  });
}

/**
 * Parse `html` into a shim container and run `hydrate()` against it with
 * `component`. If hydration raises, throws an error quoting the start of
 * the HTML; the original error, whose stack points at the offending
 * runtime call, is its `cause`.
 *
 * Called internally when `renderToString({ verifyHydration: true })`.
 */
function verifyHydrate(html: string, component: () => unknown): void {
  const doc = globalThis.document as unknown as {
    createElement(tag: string): SElement;
  };
  const container = doc.createElement('div');
  // This parser leaves a `<mkt-slot>` in a table where it is, and the shim cannot
  // search for the comments that the HTML has instead.
  (container as unknown as { innerHTML: string }).innerHTML =
    html.replace(/<!--(\/?mkt-slot\b[^>]*)-->/g, '<$1>');

  try {
    const disposeHydrate = hydrate(
      component as () => Node,
      container as unknown as HTMLElement,
    );
    flushSync();
    disposeHydrate();
  } catch (err) {
    const cause = err instanceof Error ? err : new Error(String(err));
    const wrapped = new Error(
      `[mikata/server] hydration verify failed: ${cause.message}\n` +
        `  HTML (first 400 chars): ${html.slice(0, 400)}${html.length > 400 ? '...' : ''}`,
    );
    (wrapped as { cause?: unknown }).cause = cause;
    throw wrapped;
  }
}

function serializeChildren(parent: SNode): string {
  let out = '';
  for (const child of parent.childNodes) out += serializeNode(child);
  return out;
}

function coerceToNode(value: unknown): SNode | null {
  if (value == null) return null;
  // Our shim uses SNode, but upstream types are `Node`. Duck-type on
  // nodeType so users returning real Node-shaped things pass through.
  if (typeof value === 'object' && value !== null && 'nodeType' in value) {
    return value as unknown as SNode;
  }
  return null;
}

export { installShim } from './dom-shim';
// Re-export the canonical SSR flag from `@mikata/runtime` so callers
// that only depend on `@mikata/server` can still branch on it without
// reaching for a second package.
export { isSSR } from '@mikata/runtime';
export { escapeStateScript, renderStateScript, escapeText, escapeAttr } from './serialize';
export {
  _ssr,
  _ssrEscape,
  _ssrInsert,
  _ssrSlot,
  _ssrSlots,
  _ssrFragment,
  _ssrClass,
  _ssrStyle,
  _ssrAttr,
  _ssrSpread,
  _ssrAttrs,
  _ssrTextarea,
  _ssrSelect,
  _ssrComponent,
  _ssrMergeProps,
  _isSSRHtml,
  type _SSRHtml,
} from './ssr-helpers';
