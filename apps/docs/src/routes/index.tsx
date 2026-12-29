import { computed, signal } from '@mikata/reactivity';
import { onCleanup } from '@mikata/runtime';
import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { Button } from '@mikata/ui';
import { createIcon, ChevronRight, Refresh } from '@mikata/icons';
import { CodeBlock, highlight } from '../components/CodeBlock';
import { PackageManagerTabs } from '../components/PackageManagerTabs';

const heroCode = await highlight(
  `import { signal, computed } from 'mikata';

function Counter() {
  const [count, setCount] = signal(0);
  const doubled = computed(() => count() * 2);

  // Runs once on mount. Only the text bindings update.
  return (
    <button onClick={() => setCount((n) => n + 1)}>
      Count: {count()} · Doubled: {doubled()}
    </button>
  );
}`,
  'tsx',
);

const journeys = [
  {
    title: 'Quick Start',
    href: '/start/install',
    description:
      'Scaffold a Vite or Kit project with create-mikata and build your first reactive app in minutes.',
  },
  {
    title: 'Signals & Compiled JSX',
    href: '/core/reactivity',
    description:
      'Learn signals, computed values, effects, control flow, and how JSX compiles directly to DOM updates.',
  },
  {
    title: '@mikata/kit',
    href: '/routing/kit',
    description:
      'File-based routing, server loaders, form actions, SSR, SSG prerendering, and Node or edge adapters.',
  },
  {
    title: '@mikata/ui',
    href: '/ui/overview',
    description:
      '80+ accessible components with tokens, dark mode, live playgrounds, and generated props tables.',
  },
  {
    title: 'State, Forms & i18n',
    href: '/state/stores',
    description:
      'Modular packages for structured stores, async queries, storage persistence, validation, and ICU i18n.',
  },
  {
    title: 'Packages & API Index',
    href: '/api',
    description:
      'Browse every public export across all 16 Mikata packages with install commands and usage guides.',
  },
] as const;

function HeroSignalDemo() {
  const [count, setCount] = signal(0);
  const [writes, setWrites] = signal(0);
  const [pulse, setPulse] = signal(false);
  const doubled = computed(() => count() * 2);
  let pulseTimer: ReturnType<typeof setTimeout> | undefined;

  onCleanup(() => clearTimeout(pulseTimer));

  const triggerPulse = () => {
    setPulse(false);
    if (pulseTimer) clearTimeout(pulseTimer);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        setPulse(true);
        pulseTimer = setTimeout(() => setPulse(false), 450);
      });
    } else {
      setPulse(true);
      pulseTimer = setTimeout(() => setPulse(false), 450);
    }
  };

  const increment = () => {
    setCount((n) => n + 1);
    setWrites((n) => n + 2);
    triggerPulse();
  };

  const reset = () => {
    setCount(0);
    setWrites(0);
    setPulse(false);
  };

  return (
    <div class="home-demo-card">
      <CodeBlock title="Counter.tsx" html={heroCode} />
      <div class="home-demo-stage">
        <div class="home-demo-controls">
          <div class="home-demo-actions">
            <Button size="sm" onClick={increment}>
              Increment +1
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={count() === 0}
              onClick={reset}
              aria-label="Reset counter"
            >
              {createIcon(Refresh, { size: 14 })}
            </Button>
          </div>
          <div class="home-demo-readout" aria-live="polite">
            <span class="home-demo-pill" data-pulse={pulse() ? 'true' : 'false'}>
              Count: <strong>{count()}</strong>
            </span>
            <span class="home-demo-pill" data-pulse={pulse() ? 'true' : 'false'}>
              Doubled: <strong>{doubled()}</strong>
            </span>
          </div>
        </div>
        <div class="home-demo-metrics">
          <div class="home-demo-metric">
            <span>Component body runs</span>
            <strong class="metric-good">1 (always)</strong>
          </div>
          <div class="home-demo-metric">
            <span>Targeted DOM updates</span>
            <strong class="metric-accent">{writes()}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  useMeta({
    title: 'Mikata - signals + no-VDOM UI framework',
    description:
      'Mikata is a UI framework built on signals, compile-time JSX, and zero virtual DOM.',
  });

  return (
    <section class="docs-home">
      <div class="home-hero">
        <div class="home-hero-copy">
          <p class="home-eyebrow">Zero VDOM · Compile-time JSX · Fine-grained Signals</p>
          <h1>Build reactive UIs where components run once.</h1>
          <p class="home-lead">
            Mikata compiles JSX directly into DOM operations and binds signal
            reads straight to the exact text nodes, attributes, and branches
            that change. Ergonomic by default, fast by construction.
          </p>
          <div class="home-cta-row">
            <Link to="/start/introduction" class="home-cta-primary">
              <span>Get started</span>
              {createIcon(ChevronRight, { size: 16 })}
            </Link>
            <Link to="/ui/overview" class="home-cta-secondary">
              Explore @mikata/ui
            </Link>
            <Link to="/api" class="home-cta-link">
              API index
            </Link>
          </div>
          <PackageManagerTabs pnpm="pnpm create mikata my-app" compact />
        </div>
        <HeroSignalDemo />
      </div>

      <div class="home-journeys">
        <h2 class="home-journeys-heading">Explore the documentation</h2>
        <div class="home-cards">
          {journeys.map((item) => (
            <Link to={item.href} class="home-card">
              <div class="home-card-header">
                <h3>{item.title}</h3>
                {createIcon(ChevronRight, { size: 16, class: 'home-card-arrow' })}
              </div>
              <p>{item.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
