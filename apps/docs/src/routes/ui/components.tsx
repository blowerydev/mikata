import { signal } from '@mikata/reactivity';
import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { ComponentProps } from '../../components/ComponentProps';

export const nav = { title: 'Component props', section: 'UI', order: 10 };

export default function UIComponents() {
  useMeta({
    title: 'Component props - Mikata',
    description: 'Every @mikata/ui component and its props, generated from the package types.',
  });

  const [filter, setFilter] = signal('');
  const [openAll, setOpenAll] = signal<boolean | null>(null);

  return (
    <article>
      <h1>Component props</h1>
      <p>
        Every component in <code>@mikata/ui</code>. Open one to see its props,
        which are read from the package's TypeScript types when this site is
        built.
      </p>
      <p>
        Except where a component's types say otherwise, all of them accept{' '}
        <code>class</code> and <code>ref</code> for the root element. Those with
        more than one part take <code>classNames</code>, an object that adds a
        class to each named part. The type of a color is{' '}
        <code>MikataColor</code>: a built-in palette name or one from your theme.
        Sizes are <code>'xs'</code> to <code>'xl'</code>.
      </p>

      <div class="props-toolbar">
        <input
          type="search"
          class="api-filter"
          aria-label="Filter components and props"
          placeholder="Filter components or prop names (e.g. Table, loading, size)..."
          onInput={(e: Event) => {
            setOpenAll(null);
            setFilter((e.currentTarget as HTMLInputElement).value);
          }}
        />
        <div class="props-toolbar-actions">
          <button type="button" onClick={() => setOpenAll(true)}>Expand all</button>
          <button type="button" onClick={() => setOpenAll(false)}>Collapse all</button>
        </div>
      </div>

      <h2>Layout</h2>
      <ComponentProps group="Layout" filter={filter()} openAll={openAll()} />

      <h2>Typography</h2>
      <ComponentProps group="Typography" filter={filter()} openAll={openAll()} />

      <h2>Buttons</h2>
      <ComponentProps group="Buttons" filter={filter()} openAll={openAll()} />

      <h2>Form inputs</h2>
      <ComponentProps group="Form Inputs" filter={filter()} openAll={openAll()} />

      <h2>Dates</h2>
      <ComponentProps group="Dates" filter={filter()} openAll={openAll()} />

      <h2>Data display</h2>
      <ComponentProps group="Data Display" filter={filter()} openAll={openAll()} />

      <h2>Large lists</h2>
      <ComponentProps group="Virtualization" filter={filter()} openAll={openAll()} />

      <h2>Navigation</h2>
      <ComponentProps group="Navigation" filter={filter()} openAll={openAll()} />

      <h2>Feedback</h2>
      <ComponentProps group="Feedback" filter={filter()} openAll={openAll()} />

      <h2>Overlays</h2>
      <ComponentProps group="Overlays" filter={filter()} openAll={openAll()} />

      <h2>Behavior</h2>
      <ComponentProps group="Behavior" filter={filter()} openAll={openAll()} />

      <h2>Where next</h2>
      <ul>
        <li><Link to="/ui/overview">UI overview</Link> shows how to set up the stylesheet and theme.</li>
        <li><Link to="/ui/utilities">UI utilities</Link> covers the helpers that are not components.</li>
        <li><Link to="/ui/theming">Theming</Link> covers colors, default props and dark mode.</li>
      </ul>
    </article>
  );
}
