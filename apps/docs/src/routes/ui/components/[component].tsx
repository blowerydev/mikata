import { computed, signal } from '@mikata/reactivity';
import { each, show } from '@mikata/runtime';
import { useMeta } from '@mikata/kit/head';
import { Link, useParams } from '@mikata/router';
import { createIcon, ExternalLink } from '@mikata/icons';
import { componentGroups } from 'virtual:ui-components';
import type { ComponentDoc, PropDoc } from '../../../../ui-props';
import { COMPONENT_DEMOS } from '../../../demos';
import {
  categoryForSourceGroup,
  companionNamesFor,
  COMPONENT_META,
  componentPath,
  componentSlug,
  PAIRED_COMPONENTS,
} from '../../../ui-catalog';

interface ResolvedComponentPage {
  slug: string;
  doc: ComponentDoc;
  companions: ComponentDoc[];
  categoryLabel: string;
  categoryHref: string;
  summary: string;
  related: { name: string; summary: string; path: string }[];
}

const ALL_BY_NAME = new Map<string, { doc: ComponentDoc; group: string }>(
  componentGroups.flatMap((g) => g.components.map((c) => [c.name, { doc: c, group: g.title }])),
);

const PAGES: ResolvedComponentPage[] = (() => {
  const list: ResolvedComponentPage[] = [];
  for (const group of componentGroups) {
    const cat = categoryForSourceGroup(group.title);
    for (const doc of group.components) {
      if (PAIRED_COMPONENTS[doc.name]) continue;
      const companions = companionNamesFor(doc.name)
        .map((name) => ALL_BY_NAME.get(name)?.doc)
        .filter((d): d is ComponentDoc => !!d);
      const meta = COMPONENT_META[doc.name];
      const relatedNames = meta?.related ?? [];
      const related = relatedNames
        .filter((name) => ALL_BY_NAME.has(name) && !PAIRED_COMPONENTS[name])
        .map((name) => ({
          name,
          summary: COMPONENT_META[name]?.summary ?? '',
          path: componentPath(name),
        }));
      list.push({
        slug: componentSlug(doc.name),
        doc,
        companions,
        categoryLabel: cat.label,
        categoryHref: cat.href,
        summary: meta?.summary ?? `Interactive reference and props for ${doc.name}.`,
        related,
      });
    }
  }
  return list;
})();

const PAGE_BY_SLUG = new Map<string, ResolvedComponentPage>(PAGES.map((p) => [p.slug, p]));

export async function getStaticPaths() {
  return PAGES.map((p) => ({ component: p.slug }));
}

function RenderSlot(props: { render: () => Node }) {
  return props.render();
}

function PropsTable(props: { propsList: readonly PropDoc[] }) {
  return show(
    () => props.propsList.length > 0,
    () => (
      <div class="comp-props-table-wrap">
        <table class="comp-props-table">
          <thead>
            <tr>
              <th>Prop</th>
              <th>Type</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {props.propsList.map((prop) => (
              <tr>
                <td class="comp-prop-name">
                  <code>{prop.name}</code>
                  {prop.required ? <span class="comp-prop-required">required</span> : null}
                </td>
                <td class="comp-prop-type">
                  <code>{prop.type}</code>
                </td>
                <td>{prop.description || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
    () => <p class="comp-no-props">Accepts standard <code>class</code>, <code>ref</code>, and root element props.</p>,
  );
}

export default function ComponentDetailPage() {
  const params = useParams<{ component: string }>();
  const page = computed(() => PAGE_BY_SLUG.get(params().component) ?? PAGES[0]!);
  const [copiedImport, setCopiedImport] = signal(false);

  const importLine = computed(() => {
    const p = page();
    const names = [p.doc.name, ...p.companions.map((c) => c.name)].join(', ');
    return `import { ${names} } from '@mikata/ui';`;
  });

  const copyImport = () => {
    const text = importLine();
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedImport(true);
    setTimeout(() => setCopiedImport(false), 1400);
  };

  useMeta(() => ({
    title: `${page().doc.name} - @mikata/ui`,
    description: page().summary,
  }));

  return (
    <article class="comp-detail">
      <nav class="comp-breadcrumb" aria-label="Breadcrumb">
        <Link to="/ui/components">Components</Link>
        <span aria-hidden="true">/</span>
        <Link to={page().categoryHref}>{page().categoryLabel}</Link>
        <span aria-hidden="true">/</span>
        <span>{() => page().doc.name}</span>
      </nav>

      <div class="pkg-header">
        <h1>{() => page().doc.name}</h1>
        <div class="pkg-badges">
          <a
            href={`https://github.com/blowerydev/mikata/tree/main/packages/ui/src/components/${page().doc.sourceDir}`}
            target="_blank"
            rel="noreferrer"
            class="pkg-source-link"
          >
            <span>Source</span>
            {createIcon(ExternalLink, { size: 13 })}
          </a>
        </div>
      </div>

      <p class="comp-summary">{() => page().summary}</p>

      <div class="comp-import-bar">
        <code>{() => importLine()}</code>
        <button type="button" class="playground-copy" onClick={copyImport}>
          {() => (copiedImport() ? 'Copied' : 'Copy')}
        </button>
      </div>

      <h2>Playground</h2>
      <div class="comp-playground-slot">
        {() => {
          const demo = COMPONENT_DEMOS[page().doc.name];
          return demo ? demo.playground() : <p>No interactive demo registered.</p>;
        }}
      </div>

      {show(
        () => (COMPONENT_DEMOS[page().doc.name]?.examples?.length ?? 0) > 0,
        () => (
          <section class="comp-examples-section">
            <h2>Examples</h2>
            {each(
              () => COMPONENT_DEMOS[page().doc.name]?.examples ?? [],
              (ex) => (
                <div class="comp-example-block">
                  <h3>{ex.title}</h3>
                  {show(
                    () => !!ex.description,
                    () => <p>{ex.description}</p>,
                  )}
                  <div class="comp-example-stage"><RenderSlot render={ex.render} /></div>
                  <pre class="comp-example-code"><code>{ex.code}</code></pre>
                </div>
              ),
            )}
          </section>
        ),
      )}

      <h2>Props</h2>
      <p class="comp-props-note">
        Generated from <code>packages/ui/src/components/{() => page().doc.sourceDir}</code>. All
        components also accept <code>class</code> and <code>ref</code> on the root element.
      </p>
      {() => <PropsTable propsList={page().doc.props} />}

      {show(
        () => page().doc.parts.length > 0,
        () => (
          <div class="comp-slots">
            <h3>Style slots (<code>classNames</code>)</h3>
            <div class="pkg-exports-list">
              {each(
                () => page().doc.parts,
                (slot) => <code class="pkg-export-chip">{slot}</code>,
              )}
            </div>
          </div>
        ),
      )}

      <div class="comp-companions">
        {each(
          () => page().companions,
          (companion) => (
            <section id={companion.name} class="comp-companion-section">
              <h3><code>{companion.name}</code> props</h3>
              <PropsTable propsList={companion.props} />
              {show(
                () => companion.parts.length > 0,
                () => (
                  <div class="comp-slots">
                    <span class="comp-slots-label"><code>classNames</code> slots:</span>
                    <div class="pkg-exports-list">
                      {each(
                        () => companion.parts,
                        (slot) => <code class="pkg-export-chip">{slot}</code>,
                      )}
                    </div>
                  </div>
                ),
              )}
            </section>
          ),
          undefined,
          { key: (c) => c.name },
        )}
      </div>

      {show(
        () => page().related.length > 0,
        () => (
          <section>
            <h2>Related components</h2>
            <div class="comp-related-grid">
              {each(
                () => page().related,
                (rel) => (
                  <Link to={rel.path} class="comp-related-card">
                    <div class="comp-related-head">
                      <code>{rel.name}</code>
                      <span aria-hidden="true">→</span>
                    </div>
                    <p>{rel.summary}</p>
                  </Link>
                ),
                undefined,
                { key: (r) => r.name },
              )}
            </div>
          </section>
        ),
      )}
    </article>
  );
}
