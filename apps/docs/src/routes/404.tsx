import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { createIcon, ChevronRight, Search } from '@mikata/icons';
import { openDocsSearch } from '../components/DocsNavigation';

const RECOVERY_LINKS = [
  { title: 'Introduction', to: '/start/introduction', desc: 'Learn Mikata’s signals and run-once component model.' },
  { title: 'Reactivity', to: '/core/reactivity', desc: 'Signals, computed values, effects, and batching.' },
  { title: '@mikata/ui', to: '/ui/overview', desc: '80+ accessible components, themes, and playgrounds.' },
  { title: 'API index', to: '/api', desc: 'Browse every public export across all Mikata packages.' },
] as const;

export default function NotFound() {
  useMeta({ title: 'Not found - Mikata docs' });
  return (
    <section class="notfound-page">
      <p class="notfound-code">404</p>
      <h1>Page not found</h1>
      <p class="notfound-lead">
        The documentation page you’re looking for may have moved or doesn’t exist.
      </p>
      <div class="notfound-actions">
        <button type="button" class="home-cta-primary" onClick={openDocsSearch}>
          {createIcon(Search, { size: 15 })}
          <span>Search docs</span>
        </button>
        <Link to="/" class="home-cta-secondary">
          Back to home
        </Link>
      </div>
      <div class="home-cards">
        {RECOVERY_LINKS.map((item) => (
          <Link to={item.to} class="home-card">
            <div class="home-card-header">
              <h3>{item.title}</h3>
              {createIcon(ChevronRight, { size: 15, class: 'home-card-arrow' })}
            </div>
            <p>{item.desc}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
