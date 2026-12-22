import { Link } from '@mikata/router';
import { useMeta } from '@mikata/kit/head';
import { signal } from '@mikata/reactivity';
import { each } from '@mikata/runtime';
import { apis } from 'virtual:docs-index';

export const nav = { title: 'API index', section: 'Packages', order: 0 };

export default function ApiIndex() {
  useMeta({ title: 'API index - Mikata', description: 'Find documented Mikata APIs by name or package.' });
  const [filter, setFilter] = signal('');
  const matches = () => apis.filter(item =>
    [item.name, item.package, item.kind, item.description].join(' ').toLowerCase().includes(filter()));
  return (
    <article>
      <h1>API index</h1>
      <p>Find a documented API and open its package reference.</p>
      <input class="api-filter" aria-label="Filter APIs" type="search" placeholder="Name, package or purpose"
        onInput={(event: Event) => setFilter((event.currentTarget as HTMLInputElement).value.trim().toLowerCase())} />
      <p role="status">{matches().length} entries</p>
      <dl class="api-results">
        {each(matches, item => (
          <div>
            <dt><Link to={item.path}>{item.name}</Link> <small>{item.package}</small></dt>
            <dd>{item.description}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
