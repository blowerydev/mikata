import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { ComponentProps } from '../../components/ComponentProps';

export const nav = { title: 'Component props', section: 'UI', order: 10 };

export default function UIComponents() {
  useMeta({
    title: 'Component props - Mikata',
    description: 'Every @mikata/ui component and its props, generated from the package types.',
  });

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

      <h2>Layout</h2>
      <ComponentProps group="Layout" />

      <h2>Typography</h2>
      <ComponentProps group="Typography" />

      <h2>Buttons</h2>
      <ComponentProps group="Buttons" />

      <h2>Form inputs</h2>
      <ComponentProps group="Form Inputs" />

      <h2>Dates</h2>
      <ComponentProps group="Dates" />

      <h2>Data display</h2>
      <ComponentProps group="Data Display" />

      <h2>Large lists</h2>
      <ComponentProps group="Virtualization" />

      <h2>Navigation</h2>
      <ComponentProps group="Navigation" />

      <h2>Feedback</h2>
      <ComponentProps group="Feedback" />

      <h2>Overlays</h2>
      <ComponentProps group="Overlays" />

      <h2>Behavior</h2>
      <ComponentProps group="Behavior" />

      <h2>Where next</h2>
      <ul>
        <li><Link to="/ui/overview">UI overview</Link> shows how to set up the stylesheet and theme.</li>
        <li><Link to="/ui/utilities">UI utilities</Link> covers the helpers that are not components.</li>
        <li><Link to="/ui/theming">Theming</Link> covers colors, default props and dark mode.</li>
      </ul>
    </article>
  );
}
