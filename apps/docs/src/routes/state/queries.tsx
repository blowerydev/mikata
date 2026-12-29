import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Queries & mutations', section: 'State & Data', order: 2 };

const queryExample = await highlight(
  `import { createQuery } from '@mikata/store';

const userQuery = createQuery({
  key: () => ['user', userId()],
  fn: async ([, id], { signal }) => {
    const res = await fetch(\`/api/users/\${id}\`, { signal });
    if (!res.ok) throw new Error('Could not load user');
    return res.json() as Promise<User>;
  },
  enabled: () => userId() !== null,
  staleTime: 30_000,
  maxCacheEntries: 25,
  retry: 2,
  tags: () => ['user', \`user:\${userId()}\`],
});

export function UserPanel() {
  return (
    <section>
      {userQuery.isLoading() && <p>Loading...</p>}
      {userQuery.isError() && <p>{userQuery.error()?.message}</p>}
      {userQuery.isSuccess() && <h2>{userQuery.data()?.name}</h2>}
    </section>
  );
}`,
  'tsx',
);

const mutationExample = await highlight(
  `import { createMutation, invalidateTags, useQueryClient } from '@mikata/store';

const client = useQueryClient();

const saveUser = createMutation({
  fn: async (input: UserPatch) => {
    const res = await fetch(\`/api/users/\${input.id}\`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error('Could not save user');
    return res.json() as Promise<User>;
  },
  onSuccess: (user) => {
    client.setQueryData(['user', user.id], user);
  },
  invalidates: (user) => ['user', \`user:\${user.id}\`],
});

await saveUser.mutate({ id: '42', name: 'Ada' });
await saveUser.mutateAsync({ id: '42', name: 'Ada' }); // throws on error
await invalidateTags('user');`,
  'ts',
);

export default function Queries() {
  useMeta({
    title: 'Queries and mutations - @mikata/store',
    description: 'Fetch, cache, refetch, and invalidate async data with Mikata queries.',
  });

  return (
    <article>
      <h1>Queries &amp; mutations</h1>
      <p>
        Queries wrap async reads in Mikata signals. They track status, cache
        hydrated SSR data, abort obsolete requests, retry failures, and refetch
        when their reactive key changes.
      </p>

      <h2>Create a query</h2>
      <p>
        Provide a reactive <code>key</code> and an async <code>fn</code>. The
        fetch function receives the current key and an <code>AbortSignal</code>{' '}
        so it can cancel older requests when the key changes.
      </p>
      <CodeBlock html={queryExample} />

      <table>
        <thead>
          <tr>
            <th>Result field</th>
            <th>Meaning</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>data</code>
            </td>
            <td>Read signal for the latest successful value.</td>
          </tr>
          <tr>
            <td>
              <code>error</code>
            </td>
            <td>Read signal for the latest failure.</td>
          </tr>
          <tr>
            <td>
              <code>status</code>
            </td>
            <td>
              <code>'idle'</code>, <code>'loading'</code>, <code>'error'</code>,
              or <code>'success'</code>.
            </td>
          </tr>
          <tr>
            <td>
              <code>isFetching</code>
            </td>
            <td>True while any fetch is in flight, including background refetches.</td>
          </tr>
          <tr>
            <td>
              <code>refetch()</code>
            </td>
            <td>Runs the query function with the current key.</td>
          </tr>
        </tbody>
      </table>

      <h2>Cache keys and SSR</h2>
      <p>
        Keys are deterministically stringified for hydration. During server
        rendering, queries register with the SSR registry so the renderer can
        await the first fetch and embed the data. Queries sharing a key fetch
        once and all render the result. Failed server fetches are not retried
        by default (retries would hold up the render); the client fetches again
        with its normal retry policy.
      </p>
      <p>
        On the client, matching keys read from{' '}
        <code>window.__MIKATA_STATE__</code> instead of fetching. That payload
        only describes the page as served, so each key is dropped after the
        hydration pass: a query created later, after a client-side navigation,
        fetches fresh data. If the server uses a custom{' '}
        <code>stateGlobal</code>, call <code>setHydrationGlobal()</code> with
        the same name on the client.
      </p>

      <h2>Shared cache and QueryClient</h2>
      <p>
        Standalone <code>createQuery()</code> calls keep a private cache so
        unrelated queries cannot collide on short keys or leak across SSR
        requests. To share cache and deduplicate concurrent in-flight fetches
        across components, create a client with <code>createQueryClient()</code>{' '}
        and provide it via <code>provideQueryClient()</code> (or pass{' '}
        <code>client</code> directly). Read the active client from descendants
        with <code>useQueryClient()</code>, call{' '}
        <code>client.setQueryData(key, value)</code> for optimistic updates,{' '}
        <code>client.getQueryData(key)</code> to inspect cached entries, or{' '}
        <code>client.prefetchQuery(...)</code> to warm the cache ahead of time.
      </p>

      <h2>Mutations and tags</h2>
      <p>
        Mutations expose <code>status</code>, <code>isLoading</code>,{' '}
        <code>isError</code>, <code>isSuccess</code>, non-throwing{' '}
        <code>mutate()</code>, and throwing <code>mutateAsync()</code>. Tag
        invalidations via <code>invalidateTags()</code> refetch matching queries
        once even when several tags overlap.
      </p>
      <CodeBlock html={mutationExample} />

      <h2>Loading strategies</h2>
      <ul>
        <li>
          Use <code>initialData</code> when a parent route already loaded the
          first value.
        </li>
        <li>
          Use <code>enabled</code> to wait for required params or auth state.
        </li>
        <li>
          Use <code>suspend: true</code> inside a Mikata <code>&lt;Suspense&gt;</code>{' '}
          boundary for the first fetch only.
        </li>
        <li>
          Use <code>keepPreviousData: true</code> when switching keys should keep
          the previous key&apos;s data visible while the new key loads (by default,
          data clears on an uncached key switch to avoid stale-data bleed).
        </li>
        <li>
          Use <code>retry: false</code> for validation-style requests that should
          fail immediately.
        </li>
        <li>
          Use <code>staleTime</code> to reuse data when a key comes back while
          it is still fresh, such as switching tabs back and forth. Explicit{' '}
          <code>refetch()</code> and tag invalidation always fetch.
        </li>
        <li>
          Set <code>maxCacheEntries</code> to give a query its own bounded LRU
          cache (default 100 entries on the shared client, or zero to disable
          reuse).
        </li>
      </ul>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/state/stores">Stores</Link> covers structured client state.
        </li>
        <li>
          <Link to="/app/api-routes">API routes</Link> shows a server endpoint
          shape that pairs well with queries.
        </li>
      </ul>
    </article>
  );
}
