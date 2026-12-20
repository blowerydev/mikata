# Mikata roadmap

This tracker follows the review of 0.1.0 at `3b2720d`. Check an item when its behavior is verified. Keep the evidence or remaining limitations with the relevant phase.

## Direction

Keep the single-run component model, signal-based reactivity, compiled DOM operations and independently usable packages. Prioritize correctness at package boundaries and application-level performance. The next milestone is a stability and integration release.

## Phase 1 — Correctness and reliability

- [x] **P1.1 · Kit loaders** — First visits to delayed route modules load data once. Superseded imports and loads cannot update the current page. Cover failure and retry.
- [x] **P1.2 · Forms** — Hydrate the visible form, preserve entered values and hidden fields, and run validation once. Default enhanced submissions preserve the deployment base, query and initiating button. Test native fallback and redirects.
- [x] **P1.3 · Package interoperability** — Verify real ESM and CommonJS consumers see the same loader results, action data, metadata and CSRF field through Kit subpath exports.
- [x] **P1.4 · Store retries** — Switching keys or disposing during a retry delay prevents stale state, errors and further attempts.
- [x] **P1.5 · Mount lifetime** — Disposing during imports or deferred hydration prevents later attachment. Release router, history and subscriptions exactly once.
- [x] **P1.6 · Router outlets** — Navigate into and out of multi-root and empty fragments, including server-rendered pages. Preserve sibling DOM and dispose previous scopes.
- [x] **P1.7 · Head management** — Adopt framework-managed SSR tags. Verify title and description after navigation and cleanup while preserving unrelated tags.
- [x] **P1.8 · Verification** — Keep regressions for each fix, run the recursive build, package typecheck, lint, framework and docs tests, then smoke-test production output in Chrome.

### Verification record

The recursive build (`pnpm -r build`), package typecheck (`pnpm typecheck`) and lint (`pnpm lint`) passed on Node 22.14.0 and pnpm 10.33.0. Lint retained the 70 existing warnings. The final `pnpm test:run` passed 1,885 framework and integration tests plus 10 docs tests, including 14 new regression cases. The [ThemeProvider test](../integration/src/ssr.test.ts) now imports the UI package during collection to keep module transformation outside the five-second hydration test.

Local production Chrome checks verified a delayed route loading only the latest user, a compiled fragment page hydrating a form and redirecting after a single PATCH, and one correct title and description across docs navigation and Back. Browser automation in CI remains in Phase 4.

### Implementation notes

- [Kit lifecycle tests](../packages/kit/__tests__/client-lifecycle.test.ts) exercise shared delayed imports, retry on revisit, SSR data reuse, disposal and metadata ownership. Navigating away invalidates outstanding results. Phase 2 extends this with cancellation signals.
- [Form tests](../packages/kit/__tests__/form.test.ts) cover the adopted form and submitter. [Package tests](../integration/src/build-artifacts.test.ts) run GET and POST through both module formats under default and production conditions.
- [Query tests](../packages/store/__tests__/store.test.ts) switch keys and dispose while a retry is pending. [Lazy tests](../packages/runtime/__tests__/lazy.test.ts) check that detached layouts stay inactive.
- [Outlet tests](../packages/router/__tests__/outlet.test.ts) cover empty and multi-root pages. Fragment pages use a stable `<mkt-fragment style="display:contents">` wrapper. Single-root pages retain their DOM shape.
- Rebuild server HTML and client assets together. SSR now marks owned head tags with `data-mikata-head="ssr"` and emits the fragment wrapper. CommonJS entry points now depend on shared chunks in the distributed `dist` directory.

## Phase 2 — Application framework maturity

- [x] **P2.1 · Navigation lifetime** — Define ownership from guard evaluation through imports, loads, rendering, metadata, scroll and teardown. Add cancellation signals, route pending states and recoverable error UI.
- [x] **P2.2 · Server loaders** — Design an explicit server-only loader boundary with typed client requests. Distinguish universal loaders, queries, actions and API handlers and verify server dependencies stay out of browser bundles.
- [x] **P2.3 · Router contracts** — Centralize base paths, URL resolution, preload and navigation state behind typed interfaces. Retire cross-package reads of private router fields.
- [x] **P2.4 · Query retention** — Bound long-lived query caches with eviction independent of freshness. Measure retention while cycling many search keys.
- [x] **P2.5 · Transitions** — Implement or withdraw the unused router transition options. Document behavior and test each supported public option.

### Phase 2 implementation and checks

Phase 1 is committed as `a2693ab`. All five Phase 2 items are complete.

- P2.1 passed [navigation lifetime tests](../packages/kit/__tests__/client-lifecycle.test.ts). Guards receive an attempt signal. A successful commit supersedes the prior page’s loader signal. Shared imports finish before data loading, and scrolling follows rendering. `router.pending`, `navigationError`, `whenReady()` and `retry()` cover import and loader work. The default error view has a retry button.

- P2.2 passed [SSR and client navigation](../packages/kit/__tests__/server-loader.test.ts) and [Vite bundle tests](../packages/kit/__tests__/server-loader-build.test.ts). Browser chunks exclude the companion dependency and API handler. A runtime import of a companion fails the client build. The [loader guide](../apps/docs/src/routes/app/loaders.tsx) covers type-only imports, deployment and data choices. A live server is required for companion loads after hydration.

- P2.3 passed the Router and Kit suites, including [Link and preload checks](../packages/router/__tests__/outlet.test.ts) and base-aware forms. `router.resolve`, `preload`, `base`, `location`, `requestUrl` and `registerGuard` replace private field access. Structured targets always use logical app paths. Strings can include the mount prefix. A shared parser preserves `?` inside query values and fragments.

- P2.4 passed 39 Store tests. [Search-key cycling](../packages/store/__tests__/store.test.ts) with infinite freshness visited 1,000 keys and probed the previous 999 in reverse. The default retained 99 previous keys plus the current key, a cap of 8 retained 7 previous keys, and zero reused none. The test measures reuse through fetch counts. It does not measure heap bytes. `maxCacheEntries` bounds each query independently and disposal clears its cache.

- P2.5 removed ignored `transition` options from router, route and outlet declarations. Remove these properties and call `routeOutlet()` with no arguments. Component transitions remain available from `@mikata/runtime`. [Type checks](../packages/router/__tests__/types.test.ts) and [outlet tests](../packages/router/__tests__/outlet.test.ts) cover the public surface, custom pending/error views and same-entry retry. See the [layout guide](../apps/docs/src/routes/app/layouts.tsx).

### Phase 2 compatibility and verification

- Keep the client and server manifests on the same build. For server loaders, forward the Fetch request and cookies to `renderRoute` and return the complete result to the adapter. The [Node adapter test](../packages/kit/__tests__/adapter-node.test.ts) verifies cancellation when the client disconnects. Only JSON-safe, browser-visible data should be returned. When a layout and index page share one data key, the deepest loader wins on both the client and server.
- A production Chrome check against the local Fetch adapter made one data request to `/test/people/42?tab=posts`. The browser retained `#content`, the page displayed the expected user and the reply used `Vary: x-mikata-loader` and `Cache-Control: private, no-store`. Chrome also verified the hydrated form submitted a single PATCH and followed its redirect. The built docs kept one title, description and correct active link through Loaders → Button → Back.
- The recursive build, package typecheck, standalone TypeScript check of the router type tests, lint and `git diff --check` passed. Lint retained the 70 existing warnings. The final `pnpm test:run` passed 1,904 framework and integration tests plus 10 docs tests, up 19 cases from Phase 1.

## Phase 3 — UI and developer experience

- [ ] Coordinate dialog and drawer stacking, Escape, focus restoration, scroll locks, background accessibility and outside clicks. Verify nested dialogs with a keyboard.
- [ ] Improve default button and muted text contrast in both themes. Target 4.5:1 for ordinary text and separate foreground and background tokens.
- [ ] Extend the Button playground pattern to dialogs, select, tables, dates, forms, menus and notifications. Include keyboard, validation and loading cases.
- [ ] Restore sticky desktop navigation, handle trailing slashes in current links and use a collapsible mobile drawer. Test deep links, focus and narrow screens.
- [ ] Add searchable docs with keyboard access, an API index, page outlines, previous and next links, version navigation and copyable setup commands.
- [ ] Generate highlighted markup at build time. Confirm code pages load without Shiki, grammar and WASM requests in the browser.
- [ ] Compile and exercise documentation examples. Fix the string `LoadContext.url` example and clarify where database access may run.
- [ ] Evaluate virtualized lists and tables, a DevTools dependency graph and the VS Code extension against real application needs.

## Phase 4 — Release preparation

- [ ] Build, run and test scaffolded applications outside the workspace using packed dependencies. Include minimal, SPA, SSR and full presets.
- [ ] Align contributor requirements, CI and package engines with the locked tooling. Publish a separate runtime and browser support matrix.
- [ ] Run production browser workflows in CI for delayed imports, SSR forms, back and forward navigation, metadata, fragment outlets, overlays and repeated mount cycles.
- [ ] Monitor the ThemeProvider hydration test under CI contention. Triage lint warnings for actual leaks and improve the cleanup rule where appropriate.
- [ ] Add a performance smoke suite and scheduled benchmarks with repeated runs and tolerances. Track application hydration, navigation latency, retained heap, UI payloads, large tables and concurrent SSR.
- [ ] Document API stability, migration and release policies. Build a full-stack reference application to exercise real deployments. Reassess additional adapters and UI components afterward.

## Review baseline

The workspace moved to `E:/projects/mikata`. Reinstall dependencies with the frozen workspace lockfile after a move if package links are stale. The [comparison harness](../bench/frameworks/README.md) has a separate optional install.

The original standalone run passed 1,871 framework tests and 10 documentation tests. Lint reported 70 warnings. Two local Chrome 159 runs of the production keyed-table benchmark used ten samples per operation, reversing framework order. Mikata created 1,000 rows in 25–32 ms and 10,000 rows in 301–304 ms. Updating every tenth row took 2.6–3.0 ms. The benchmark bundle was 7.3 KB gzipped. These measurements exclude paint and serve as local reference points.
