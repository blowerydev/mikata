/**
 * Benchmarks against the built package, not the sources the other suites
 * alias to. Build-time transforms (the `__DEV__` rewrite) only show up
 * here: an inlined `process.env` read per dev check slows these paths in
 * Node without changing a line of source.
 *
 * Loads `dist/node`, the build Node resolves by default, so run
 * `pnpm build` first.
 */
import { afterAll, bench, describe } from 'vitest';

process.env.NODE_ENV = 'production';
const {
  createScope,
  effect,
  flushSync,
  onCleanup,
  renderEffect,
  signal,
} = await import('../packages/reactivity/dist/node/index.js');

const prodReactivity = await import('../packages/reactivity/dist/prod/index.js');

let sink = 0;

describe('@mikata/reactivity dist (node build)', () => {
  const [fanoutValue, setFanoutValue] = signal(0);
  let fanoutRuns = 0;
  const fanoutScope = createScope(() => {
    for (let i = 0; i < 1_000; i++) {
      effect(() => {
        fanoutRuns += fanoutValue();
      });
    }
  });

  bench('flush 1k effects from one signal write', () => {
    setFanoutValue((value: number) => value + 1);
    flushSync();
    sink = fanoutRuns;
  });

  const [textValue, setTextValue] = signal(0);
  let text = '';
  const textScope = createScope(() => {
    renderEffect(() => {
      text = String(textValue());
    });
  });

  bench('update one render effect 1k times', () => {
    for (let i = 0; i < 1_000; i++) {
      setTextValue((value: number) => value + 1);
      flushSync();
    }
    sink = text.length;
  });

  const [tick, setTick] = signal(0);
  let cleanups = 0;
  const ownerScope = createScope(() => {
    effect(() => {
      tick();
      onCleanup(() => { cleanups++; });
      effect(() => { tick(); });
    });
  });

  bench('re-run an effect that owns a cleanup and a child 1k times', () => {
    for (let i = 0; i < 1_000; i++) {
      setTick((value: number) => value + 1);
      flushSync();
    }
    sink = cleanups;
  });

  bench('prod dist: create and dispose 1k signals and render effects', () => {
    let total = 0;
    const scope = prodReactivity.createScope(() => {
      for (let i = 0; i < 1_000; i++) {
        const [get] = prodReactivity.signal(i);
        prodReactivity.renderEffect(() => {
          total += get();
        });
      }
    });
    scope.dispose();
    sink = total;
  });

  afterAll(() => {
    fanoutScope.dispose();
    textScope.dispose();
    ownerScope.dispose();
    sink = 0;
  });
});
