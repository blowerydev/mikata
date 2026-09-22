# Framework Comparison Benchmarks

This is an opt-in comparison suite for checking Mikata against other UI frameworks. It is intentionally separate from the normal `pnpm bench` regression suite:

- `bench/` answers "did Mikata get slower than itself?"
- `bench/frameworks/` answers "where does Mikata look strong or weak next to React, Vue, Svelte, and Solid?"

## Install Optional Frameworks

The root install does not include these dependencies. Install them only when you want to run cross-framework comparisons:

```sh
cd bench/frameworks
pnpm install --ignore-workspace
```

The runner skips any framework whose packages are not installed, so `pnpm bench:frameworks:quick` still works as a Mikata-only smoke test. The `--ignore-workspace` flag matters because this folder intentionally lives outside the root workspace package graph.

The Mikata adapter imports the built production output from `packages/*/dist/prod`, which keeps the comparison close to published-package behavior. Rebuild the packages first when you want to compare fresh local implementation changes.

Every framework runs in production mode: the runner sets `NODE_ENV=production` (React and Vue pick their production builds from it), and the scripts start Node with `--conditions=production` so `@mikata/server` resolves the same `dist/prod` runtime as the adapter. Running `run.ts` without that flag fails fast rather than measuring a mixed build.

If every comparison framework is reported as skipped after the repo moved, the optional install's symlinks point at the old path; reinstall with `pnpm install --ignore-workspace` in this folder.

## Run

```sh
pnpm bench:frameworks
pnpm bench:frameworks:all
pnpm bench:frameworks:quick
pnpm bench:frameworks:json
```

Useful filters:

```sh
pnpm bench:frameworks -- --framework mikata,solid
pnpm bench:frameworks -- --category dom-update
pnpm bench:frameworks -- --mode stress
pnpm bench:frameworks -- --name "update one row"
pnpm bench:frameworks -- --list
```

## Browser Benchmark

`browser/` runs the js-framework-benchmark "keyed" operations (create, replace, update every 10th row, select, swap, remove, create 10k, append, clear) in real Chrome. Prefer it over the jsdom suite for DOM-heavy questions: jsdom's DOM costs differ from a browser's (removal and insertion are O(siblings), live `childNodes` lists slow every later mutation), which can manufacture or hide gaps.

```sh
pnpm build                       # the Mikata app uses packages/*/dist/prod
pnpm bench:browser
pnpm bench:browser -- --framework mikata,solid --op create,update --runs 20
pnpm bench:browser -- --cpu-throttle 4 --json bench/frameworks/results/browser.json
```

- Each app (`browser/apps/*`) is compiled by its framework's own compiler (Mikata's JSX plugin, `babel-preset-solid`, the Svelte compiler, Vue's template compiler, React JSX) and bundled minified for production by esbuild.
- A sample is a real button click through the framework's flush and a forced style/layout, timed in the page; paint is excluded. Pages are served cross-origin isolated for 5µs timer resolution, and GC runs before each sample.
- Every timed operation is checked (row counts, selection, swapped ids, updated labels), so a broken app fails instead of reporting a fast number.
- The report adds minified/gzipped bundle size and JS heap after load and with 1,000 rows.
- It drives the installed Chrome (`channel: 'chrome'`). Single cells vary by up to ~15% between runs; compare the geometric mean or repeat runs before acting on one cell.

## Coverage

The suite favors workloads that mirror real app pressure:

- static component mount/unmount
- dynamic text updates
- keyed list reversal
- append/remove/clear list churn
- partial keyed list updates inside a 1k-row table
- conditional branch toggles, including Mikata's retained `keepAlive` mode
- stateful branch setup/disposal
- controlled text, checkbox, and select input interaction
- nested component/context-style updates
- event dispatch across 1k buttons
- SSR-to-client hydration where the harness can use real SSR markup
- server rendering where a framework exposes a simple server renderer
- mixed SSR pages with attributes, forms, links, lists, and conditionals
- route-style navigation through a persistent app shell with nested outlet text
- async data lifecycle: loading, success, refetch, error, and recovery states
- large validated forms with 75 fields
- table flows that sort, filter, paginate, edit one row, and select rows
- modal/popover-style mount disposal with document listener cleanup
- deep provider/context consumer updates
- full SSR app pages with shell, nav, form, table, links, and status regions
- hydration of full app pages where the framework harness can use real SSR markup
- mount/dispose leak sentinels that exercise cleanup paths
- scheduler/batching pressure from many state writes in one action
- fanout and dependency-chain stress tests for reactive systems
- UI fanout stress where the framework model is component-render driven

Some coverage is intentionally framework-specific:

- Svelte DOM and hydration cases need a compiled client-component harness. The current suite covers Svelte stores and compiled server rendering, including the full app-page SSR flow.
- Solid DOM cases use direct DOM construction to approximate compiled output in Node. Hydration is left out until the harness compiles Solid templates with hydration markers.
- React's reactivity fanout case uses 1k child component consumers because React does not expose signal-style subscriber primitives.

Temporary generated benchmark modules live in `bench/frameworks/.generated/`, and result JSON goes under `bench/frameworks/results/`; both are ignored by Git.

Treat the numbers as directional. They are useful for finding suspicious gaps, validating optimizations, and tracking broad movement over time. They should not be used as a release gate or as marketing copy without a more controlled benchmark environment.
