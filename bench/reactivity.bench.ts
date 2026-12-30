import { afterAll, bench, describe } from 'vitest';
import {
  batch,
  computed,
  createLazyScope,
  createScope,
  effect,
  flushSync,
  reactive,
  renderEffect,
  signal,
} from '@mikata/reactivity';

let sink = 0;

describe('@mikata/reactivity', () => {
  bench('read one signal 10k times', () => {
    const [value] = signal(1);
    let total = 0;
    for (let i = 0; i < 10_000; i++) {
      total += value();
    }
    sink = total;
  });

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
    setFanoutValue((value) => value + 1);
    flushSync();
    sink = fanoutRuns;
  });

  const [chainSource, setChainSource] = signal(0);
  const chainScope = createScope(() => {
    let current = computed(() => chainSource());
    for (let i = 0; i < 100; i++) {
      const prev = current;
      current = computed(() => prev() + 1);
    }

    bench('invalidate and read 100 computed chain', () => {
      setChainSource((value) => value + 1);
      sink = current();
    });
  });

  const [batchA, setBatchA] = signal(0);
  const [batchB, setBatchB] = signal(0);
  let batchRuns = 0;
  const batchScope = createScope(() => {
    effect(() => {
      batchRuns += batchA() + batchB();
    });
  });

  bench('batch two writes into one effect flush', () => {
    batch(() => {
      setBatchA((value) => value + 1);
      setBatchB((value) => value + 1);
    });
    flushSync();
    sink = batchRuns;
  });

  const [singleVal, setSingleVal] = signal(0);
  let singleRuns = 0;
  const singleScope = createScope(() => {
    renderEffect(() => {
      singleRuns += singleVal();
    });
  });

  bench('write single-subscriber signal 10k times', () => {
    for (let i = 0; i < 10_000; i++) {
      setSingleVal(i);
    }
    flushSync();
    sink = singleRuns;
  });

  bench('create and dispose 1k scoped render effects', () => {
    const [src] = signal(1);
    let total = 0;
    const scope = createScope(() => {
      for (let i = 0; i < 1_000; i++) {
        const s = createLazyScope(() => {
          renderEffect(() => {
            total += src();
          });
        });
        if (s) total += 1;
      }
    });
    scope.dispose();
    sink = total;
  });

  bench('create and dispose 1k static lazy scopes', () => {
    let total = 0;
    const scope = createScope(() => {
      for (let i = 0; i < 1_000; i++) {
        const s = createLazyScope(() => {
          total += i;
        });
        if (s) total += 1;
      }
    });
    scope.dispose();
    sink = total;
  });

  const multiSources = Array.from({ length: 5 }, (_, i) => signal(i));
  let multiRuns = 0;
  const multiScope = createScope(() => {
    effect(() => {
      let sum = 0;
      for (let i = 0; i < multiSources.length; i++) sum += multiSources[i]![0]();
      multiRuns += sum;
    });
  });

  bench('re-run multi-source effect (5 sources) 5k times', () => {
    for (let i = 0; i < 5_000; i++) {
      multiSources[i % 5]![1](i);
      flushSync();
    }
    sink = multiRuns;
  });

  const wideSignals = Array.from({ length: 500 }, (_, i) => signal(i));
  const wideScope = createScope(() => {
    const wideSum = computed(() => {
      let sum = 0;
      for (let i = 0; i < wideSignals.length; i++) sum += wideSignals[i]![0]();
      return sum;
    });

    bench('recompute wide fan-in computed (500 signals)', () => {
      wideSignals[0]![1]((v) => v + 1);
      sink = wideSum();
    });
  });

  const proxyState = reactive({
    count: 0,
    items: Array.from({ length: 1_000 }, (_, i) => i),
  });
  let proxyRuns = 0;
  const proxyScope = createScope(() => {
    const derived = computed(() => {
      let total = proxyState.count;
      const items = proxyState.items;
      for (let i = 0; i < items.length; i++) total += items.length;
      return total;
    });
    effect(() => {
      proxyRuns += derived();
    });
  });

  bench('reactive proxy read/write and array splice (1k items)', () => {
    proxyState.count++;
    const removed = proxyState.items.splice(0, 1);
    proxyState.items.push(removed[0]!);
    flushSync();
    sink = proxyRuns;
  });

  afterAll(() => {
    fanoutScope.dispose();
    chainScope.dispose();
    batchScope.dispose();
    singleScope.dispose();
    multiScope.dispose();
    wideScope.dispose();
    proxyScope.dispose();
  });
});

void sink;
