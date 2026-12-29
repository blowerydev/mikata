import { useMeta } from '@mikata/kit/head';
import { Link, useParams } from '@mikata/router';
import { createIcon, ExternalLink } from '@mikata/icons';
import { CodeBlock } from '../../components/CodeBlock';
import { PackageManagerTabs } from '../../components/PackageManagerTabs';

import { guides as PACKAGE_DOCS } from 'virtual:package-guides';
import { version } from 'virtual:docs-index';
import type { PackageDoc } from '../../../package-docs';

type ResolvedPackageDoc = PackageDoc & { installRaw: string };

const PACKAGE_BY_SLUG: Record<string, ResolvedPackageDoc> = Object.fromEntries(
  PACKAGE_DOCS.map((pkg) => [pkg.slug, pkg]),
);

function apiSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Array form: one nav entry per generated URL. The kit nav scanner
// inlines this list into the virtual:mikata-nav module - it must be a
// pure literal expression because the scanner evaluates it at build
// time without module scope.
export const nav = [
  { path: '/packages/mikata', title: 'mikata', section: 'Packages', order: 1 },
  { path: '/packages/reactivity', title: '@mikata/reactivity', section: 'Packages', order: 2 },
  { path: '/packages/runtime', title: '@mikata/runtime', section: 'Packages', order: 3 },
  { path: '/packages/compiler', title: '@mikata/compiler', section: 'Packages', order: 4 },
  { path: '/packages/router', title: '@mikata/router', section: 'Packages', order: 5 },
  { path: '/packages/kit', title: '@mikata/kit', section: 'Packages', order: 6 },
  { path: '/packages/server', title: '@mikata/server', section: 'Packages', order: 7 },
  { path: '/packages/store', title: '@mikata/store', section: 'Packages', order: 8 },
  { path: '/packages/persist', title: '@mikata/persist', section: 'Packages', order: 9 },
  { path: '/packages/form', title: '@mikata/form', section: 'Packages', order: 10 },
  { path: '/packages/i18n', title: '@mikata/i18n', section: 'Packages', order: 11 },
  { path: '/packages/ui', title: '@mikata/ui', section: 'Packages', order: 12 },
  { path: '/packages/icons', title: '@mikata/icons', section: 'Packages', order: 13 },
  { path: '/packages/testing', title: '@mikata/testing', section: 'Packages', order: 14 },
  { path: '/packages/eslint-plugin', title: '@mikata/eslint-plugin', section: 'Packages', order: 15 },
  { path: '/packages/create-mikata', title: 'create-mikata', section: 'Packages', order: 16 },
];

export async function getStaticPaths() {
  return PACKAGE_DOCS.map((pkg) => ({ package: pkg.slug }));
}

export default function PackagePage() {
  const params = useParams<{ package: string }>();
  const doc = () => PACKAGE_BY_SLUG[params().package] ?? PACKAGE_BY_SLUG.mikata;

  useMeta(() => ({
    title: `${doc().title} - Package reference`,
    description: doc().description,
  }));

  return (
    <article>
      <div class="pkg-header">
        <h1>{doc().title}</h1>
        <div class="pkg-badges">
          <span class="pkg-version">v{version}</span>
          <a
            href={githubHref(doc().source)}
            target="_blank"
            rel="noreferrer"
            class="pkg-source-link"
          >
            <span>Source</span>
            {createIcon(ExternalLink, { size: 13 })}
          </a>
        </div>
      </div>
      <p>{doc().description}</p>

      <h2>Install</h2>
      <PackageManagerTabs pnpm={doc().installRaw} />

      <h2>Use it when</h2>
      <ul>
        {doc().whenToUse.map((item) => (
          <li>{item}</li>
        ))}
      </ul>

      <h2>Exports</h2>
      <p class="pkg-exports-note">
        Public entry-point exports and surfaces for <code>{doc().title}</code>.
      </p>
      <div class="pkg-exports-list">
        {doc().imports.map((item) => (
          <code class="pkg-export-chip">{item}</code>
        ))}
      </div>

      <h2>Core APIs</h2>
      <table>
        <thead>
          <tr>
            <th>API</th>
            <th>Kind</th>
            <th>Use</th>
          </tr>
        </thead>
        <tbody>
          {doc().apis.map((api) => {
            const id = `api-${apiSlug(api.name)}`;
            return (
              <tr id={id} class="api-row">
                <td>
                  <a href={`#${id}`} class="api-row-anchor">
                    <code>{api.name}</code>
                  </a>
                </td>
                <td>
                  <span class="api-kind-badge">{api.kind}</span>
                </td>
                <td>{api.description}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2>Example</h2>
      <CodeBlock html={doc().example} />

      <h2>Related docs</h2>
      <ul>
        {doc().related.map((link) => (
          <li>
            <Link to={link.href}>{link.label}</Link>
          </li>
        ))}
      </ul>

      <h2>Source and tests</h2>
      <ul>
        <li>
          <a href={githubHref(doc().source)} target="_blank" rel="noreferrer">
            Source: <code>{doc().source}</code>
          </a>
        </li>
        {doc().tests.map((path) => (
          <li>
            <a href={githubHref(path)} target="_blank" rel="noreferrer">
              Reference: <code>{path}</code>
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}

function githubHref(path: string): string {
  const mode = /\.[a-z]+$/i.test(path) ? 'blob' : 'tree';
  return `https://github.com/blowerydev/mikata/${mode}/main/${path}`;
}
