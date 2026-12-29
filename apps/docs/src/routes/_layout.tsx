import { routeOutlet } from '@mikata/router';
import { createIcon, Github } from '@mikata/icons';
import { Sidebar } from '../components/Sidebar';
import { DocsTools, Outline, PageHeaderMeta, PageLinks } from '../components/DocsNavigation';
import { ThemeToggle } from '../components/ThemeToggle';

export default function Layout() {
  return (
    <div class="docs-shell">
      <a class="skip-link" href="#main-content">Skip to content</a>
      <header class="docs-topbar">
        <DocsTools />
        <div class="topbar-links">
          <ThemeToggle />
          <a
            href="https://github.com/blowerydev/mikata"
            target="_blank"
            rel="noreferrer"
            class="topbar-link topbar-link-icon"
            aria-label="GitHub repository"
            title="GitHub repository"
          >
            {createIcon(Github, { size: 18 })}
          </a>
        </div>
      </header>
      <Sidebar />
      <main id="main-content" class="docs-content" tabIndex={-1}>
        <PageHeaderMeta />
        {routeOutlet()}
        <PageLinks />
      </main>
      <Outline />
    </div>
  );
}
