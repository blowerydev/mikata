import { Link } from '@mikata/router';
import { useMeta } from '@mikata/kit/head';
import { signal } from '@mikata/reactivity';
import { each, show } from '@mikata/runtime';
import { apis } from 'virtual:docs-index';

export const nav = { title: 'API index', section: 'Packages', order: 0 };

const PACKAGES = ['All', ...Array.from(new Set(apis.map((item) => item.package)))];

export default function ApiIndex() {
  useMeta({ title: 'API index - Mikata', description: 'Find documented Mikata APIs by name or package.' });
  const [filter, setFilter] = signal('');
  const [selectedPkg, setSelectedPkg] = signal('All');

  const matches = () => {
    const term = filter();
    const pkg = selectedPkg();
    return apis.filter((item) => {
      if (pkg !== 'All' && item.package !== pkg) return false;
      if (!term) return true;
      return [item.name, item.package, item.kind, item.description]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  };

  const resetFilters = () => {
    setFilter('');
    setSelectedPkg('All');
  };

  return (
    <article>
      <h1>API index</h1>
      <p>Find a documented API and jump straight to its package reference.</p>
      <input
        class="api-filter"
        aria-label="Filter APIs"
        type="search"
        placeholder="Filter by name, package, kind, or purpose..."
        value={filter()}
        onInput={(event: Event) =>
          setFilter((event.currentTarget as HTMLInputElement).value.trim().toLowerCase())
        }
      />
      <div class="api-pkg-filters" role="group" aria-label="Filter by package">
        {PACKAGES.map((pkg) => (
          <button
            type="button"
            class="api-pkg-chip"
            aria-pressed={selectedPkg() === pkg}
            data-active={selectedPkg() === pkg ? 'true' : 'false'}
            onClick={() => setSelectedPkg(pkg)}
          >
            {pkg}
          </button>
        ))}
      </div>
      <p role="status" class="props-status">
        {() =>
          selectedPkg() === 'All' && !filter()
            ? `${matches().length} entries`
            : `Showing ${matches().length} of ${apis.length} entries`
        }
      </p>
      {show(
        () => matches().length === 0,
        () => (
          <div class="props-empty">
            <p>No APIs match the current filter.</p>
            <button type="button" onClick={resetFilters}>Reset filters</button>
          </div>
        ),
        () => (
          <dl class="api-results">
            {each(matches, (item) => (
              <div>
                <dt>
                  <Link to={item.path}>{item.name}</Link>
                  <span class="api-kind-badge">{item.kind}</span>
                  <small>{item.package}</small>
                </dt>
                <dd>{item.description}</dd>
              </div>
            ))}
          </dl>
        ),
      )}
    </article>
  );
}
