import { afterAll, bench, describe } from 'vitest';
import { createScope, effect, flushSync } from '@mikata/reactivity';
import {
  beginCollect,
  collectAll,
  createQuery,
  createQueryClient,
  createStore,
  createSelector,
  endCollect,
  stableStringify,
} from '@mikata/store';

let sink = 0;

describe('@mikata/store', () => {
  const [state, setState] = createStore({
    count: 0,
    rows: Array.from({ length: 1_000 }, (_, id) => ({ id, value: id })),
  });

  let fanoutRuns = 0;
  const fanoutScope = createScope(() => {
    for (let i = 0; i < 1_000; i++) {
      effect(() => {
        fanoutRuns += state.count;
      });
    }
  });

  bench('update one store field with 1k subscribers', () => {
    setState((draft) => {
      draft.count += 1;
    });
    flushSync();
    sink = fanoutRuns;
  });

  const selector = createSelector(() => state.count % 1_000);

  bench('select keyed row from 1k ids 10k times', () => {
    let selected = 0;
    for (let i = 0; i < 10_000; i++) {
      if (selector((i * 17) % 1_000)) selected++;
    }
    sink = selected;
  });

  const complexKey = {
    page: 3,
    filters: {
      tags: ['runtime', 'compiler', 'router'],
      range: { from: 10, to: 90 },
    },
    sort: ['updated', 'title'],
  };

  bench('stable stringify nested query key 10k times', () => {
    let total = 0;
    for (let i = 0; i < 10_000; i++) {
      total += stableStringify(complexKey).length;
    }
    sink = total;
  });

  bench('SSR collect 100 registered queries', async () => {
    beginCollect();
    try {
      createScope(() => {
        for (let i = 0; i < 100; i++) {
          createQuery({
            key: () => ['item', i],
            fn: async () => ({ id: i, value: `Item ${i}` }),
            retry: false,
          });
        }
      }).dispose();

      const result = await collectAll();
      sink = Object.keys(result).length;
    } finally {
      endCollect();
    }
  });

  const [seqStore, setSeqStore] = createStore({ a: 0, b: 0, c: 0, d: 0 });
  let seqRuns = 0;
  const seqScope = createScope(() => {
    effect(() => {
      seqRuns += seqStore.a + seqStore.b + seqStore.c + seqStore.d;
    });
  });
  flushSync();

  bench('consecutive setState calls (4 fields) 500 times', () => {
    for (let i = 0; i < 500; i++) {
      setSeqStore({ a: i });
      setSeqStore({ b: i });
      setSeqStore({ c: i });
      setSeqStore({ d: i });
    }
    flushSync();
    sink = seqRuns;
  });

  const sharedClient = createQueryClient({ maxCacheEntries: 200 });
  for (let i = 0; i < 100; i++) {
    sharedClient.setQueryData(['item', i], { id: i, value: `Item ${i}` });
  }
  const activeQueriesScope = createScope(() => {
    for (let i = 0; i < 25; i++) {
      createQuery({
        key: () => ['active', i],
        fn: async () => ({ id: i }),
        initialData: { id: i },
        staleTime: 60_000,
        retry: false,
        client: sharedClient,
      });
    }
  });
  flushSync();

  bench('QueryClient invalidateQueries by key (100 cached, 25 active) 500 times', async () => {
    for (let i = 0; i < 500; i++) {
      const k = ['item', i % 100];
      sharedClient.setQueryData(k, { id: i });
      await sharedClient.invalidateQueries(k);
    }
    sink = sharedClient.getQueryData(['item', 0]) ? 1 : 0;
  });

  bench('create and dispose 200 queries on shared QueryClient', () => {
    const scope = createScope(() => {
      for (let i = 0; i < 200; i++) {
        const q = createQuery({
          key: () => `user:${i}`,
          fn: async () => ({ id: i }),
          initialData: { id: i },
          staleTime: 60_000,
          retry: false,
          client: sharedClient,
        });
        sink += q.data()?.id ?? 0;
      }
    });
    scope.dispose();
  });

  afterAll(() => {
    fanoutScope.dispose();
    seqScope.dispose();
    activeQueriesScope.dispose();
  });
});

void sink;
