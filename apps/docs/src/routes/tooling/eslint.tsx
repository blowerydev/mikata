import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'ESLint plugin', section: 'Tooling', order: 3 };

const recommendedConfig = await highlight(
  `import tseslint from 'typescript-eslint';
import mikata from '@mikata/eslint-plugin';

export default [
  { ignores: ['dist', 'node_modules'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    // Kit apps: use mikata.configs['recommended-kit'] instead.
    ...mikata.configs.recommended,
  },
];`,
  'js',
);

const legacyConfig = await highlight(
  `{
  "parser": "@typescript-eslint/parser",
  "plugins": ["@mikata"],
  "extends": ["plugin:@mikata/legacy-recommended"]
}`,
  'json',
);

const flatConfig = await highlight(
  `import tseslint from 'typescript-eslint';
import mikata from '@mikata/eslint-plugin';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { mikata },
    rules: {
      'mikata/no-async-component': 'error',
      'mikata/rules-of-setup': 'error',
      'mikata/no-destructured-props': 'warn',
      'mikata/require-effect-cleanup': 'warn',
      'mikata/no-signal-write-in-computed': 'error',
      'mikata/require-signal-call': 'error',
      'mikata/no-signal-assignment': 'error',
      'mikata/no-stale-signal-read-in-effect': 'error',
      'mikata/prefer-selector-in-each': 'warn',
    },
  },
);`,
  'js',
);

const kitRules = await highlight(
  `const routeRules = {
  files: ['src/routes/**/*.{ts,tsx}'],
  rules: {
    'mikata/no-discarded-redirect': 'error',
    'mikata/no-api-route-default-export': 'error',
  },
}`,
  'js',
);

export default function EslintTooling() {
  useMeta({
    title: 'ESLint plugin - Mikata tooling',
    description: 'Configure @mikata/eslint-plugin and understand the recommended rules.',
  });

  return (
    <article>
      <h1>ESLint plugin</h1>
      <p>
        <code>@mikata/eslint-plugin</code> catches mistakes that TypeScript
        cannot see: setup APIs called from the wrong place, signals read without
        calling them, effects without cleanup, async components, list-wide
        selection subscriptions, and Kit route mistakes.
      </p>

      <h2>Recommended config</h2>
      <p>
        Spread the shipped config into an entry that selects your files. The
        plugin does not set a parser, so TypeScript projects also need{' '}
        <code>typescript-eslint</code>, which the first two lines provide.
      </p>
      <CodeBlock html={recommendedConfig} />
      <p>
        These configs register the plugin as <code>@mikata</code>, so rule names
        look like <code>@mikata/rules-of-setup</code>. Every rule is an error
        except <code>prefer-selector-in-each</code>, which is a warning.{' '}
        <code>recommended-kit</code> adds the two Kit rules below.
      </p>

      <h2>Choosing rules yourself</h2>
      <p>
        List the rules when you want your own severities. The scaffold's{' '}
        <code>--eslint</code> option generates this form. It registers the
        plugin as <code>mikata</code> and starts two rules as warnings, so the
        prefix and severities differ from the shipped configs.
      </p>
      <CodeBlock html={flatConfig} />

      <h2>Legacy config</h2>
      <p>
        Projects still on <code>.eslintrc</code> can extend{' '}
        <code>legacy-recommended</code> or <code>legacy-recommended-kit</code>.
      </p>
      <CodeBlock html={legacyConfig} />

      <h2>Kit route rules</h2>
      <p>
        If you list rules yourself, add this entry after the one above for file routes that use actions,
        loaders, API handlers, and redirects.
      </p>
      <CodeBlock html={kitRules} />

      <h2>Core rules</h2>
      <table>
        <thead>
          <tr>
            <th>Rule</th>
            <th>Catches</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['rules-of-setup', 'Lifecycle, context, and subscription APIs called outside component setup or a reactive scope.'],
            ['no-destructured-props', 'Destructuring props in ways that lose live getter behavior.'],
            ['no-async-component', 'Component functions declared async instead of using loaders, queries, or Suspense.'],
            ['require-effect-cleanup', 'Event listeners, intervals, observers, and similar subscriptions without teardown.'],
            ['no-signal-write-in-computed', 'Signal writes inside computed functions.'],
            ['require-signal-call', 'Using signal functions as values where a signal read was intended.'],
            ['no-signal-assignment', 'Assigning to signal variables instead of calling setters.'],
            ['no-stale-signal-read-in-effect', 'Capturing signal values outside the effect that should track them.'],
            ['prefer-selector-in-each', 'Comparing a shared signal to each() row keys instead of using createSelector().'],
          ].map(([rule, catches]) => (
            <tr>
              <td>
                <code>{rule}</code>
              </td>
              <td>{catches}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Kit-only rules</h2>
      <table>
        <thead>
          <tr>
            <th>Rule</th>
            <th>Catches</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>no-discarded-redirect</code>
            </td>
            <td>Calling a redirect helper without returning or throwing its result.</td>
          </tr>
          <tr>
            <td>
              <code>no-api-route-default-export</code>
            </td>
            <td>Mixing a default route component export into API route modules.</td>
          </tr>
        </tbody>
      </table>

      <h2>Component library rule</h2>
      <p>
        <code>no-imperative-dom-in-ui</code> is not part of any config. It
        reports <code>document.createElement()</code> in component code, where
        creating nodes by hand breaks hydration. Turn it on for packages that
        ship components.
      </p>

      <h2>Tuning severity</h2>
      <p>
        New projects can start with cleanup and prop-destructuring rules as
        warnings while migrating. Rules that can change runtime behavior, such
        as signal writes in computed functions, should stay errors.
      </p>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/packages/eslint-plugin">@mikata/eslint-plugin reference</Link>{' '}
          covers the package entry.
        </li>
        <li>
          <Link to="/core/runtime">Runtime lifecycle</Link> explains setup and
          cleanup.
        </li>
        <li>
          <Link to="/core/reactivity">Reactivity</Link> explains signal reads
          and effects.
        </li>
      </ul>
    </article>
  );
}
