// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DOCS_SITE_URL,
  htmlToMarkdown,
  renderPackageDocMarkdown,
  renderUiPropsMarkdown,
} from '../llms-markdown';
import { collectRouteNav, demoteHeadings, TOPIC_BUNDLES } from '../generate-llms';
import { PACKAGE_DOCS } from '../package-docs';
import { readComponentDocs } from '../ui-props';

const docsDir = resolve(process.cwd());
const repoDir = resolve(docsDir, '../..');

describe('LLM docs markdown conversion', () => {
  it('converts prerendered article HTML while stripping interactive UI chrome', () => {
    const html = `
      <html><body><main>
        <article>
          <h1>Reactivity</h1>
          <p>Read <a href="/mikata/core/runtime">Components &amp; JSX</a> or <a href="https://example.com">external</a>.</p>
          <h2 id="signals">Signals<a class="heading-anchor" href="#signals">#</a></h2>
          <aside class="callout callout-warning">
            <div class="callout-title"><svg></svg><span>Watch out</span></div>
            <div class="callout-body"><p>Never destructure <code>props</code>.</p></div>
          </aside>
          <div class="codeblock-wrapper pm-tabs">
            <div class="codeblock-header">
              <div class="pm-tabs-list"><button>pnpm</button><button>npm</button></div>
              <button class="codeblock-copy">Copy</button>
            </div>
            <pre class="pm-tabs-pre"><code>pnpm add mikata</code></pre>
          </div>
          <div class="codeblock-wrapper">
            <div class="codeblock-header">
              <div class="codeblock-meta"><span class="codeblock-title">Counter.tsx</span><span class="codeblock-lang">TSX</span></div>
              <button class="codeblock-copy">Copy</button>
            </div>
            <div class="codeblock"><pre data-lang="tsx"><code><span class="line">const [n, setN] = signal(0);</span></code></pre></div>
          </div>
          <div class="playground">
            <div class="playground-preview"><button>Interactive click</button></div>
            <div class="playground-controls"><button>Reset defaults</button></div>
            <div class="playground-code"><code>&lt;Button size="sm"&gt;Save&lt;/Button&gt;</code><button class="playground-copy">Copy JSX</button></div>
          </div>
          <div class="component-list">
            <a href="/mikata/ui/components#Button"><code>Button</code></a>
            <a href="/mikata/ui/components#ActionIcon"><code>ActionIcon</code></a>
          </div>
        </article>
      </main></body></html>
    `;

    const md = htmlToMarkdown(html);
    expect(md).toContain('# Reactivity');
    expect(md).toContain(`[Components & JSX](${DOCS_SITE_URL}/core/runtime.md)`);
    expect(md).toContain('[external](https://example.com)');
    expect(md).toContain('## Signals\n');
    expect(md).not.toContain('Signals#');
    expect(md).toContain('> **Watch out:** Never destructure `props`.');
    expect(md).toContain('```bash\npnpm add mikata\n```');
    expect(md).toContain('**Counter.tsx**\n\n```tsx\nconst [n, setN] = signal(0);\n```');
    expect(md).toContain('```tsx\n<Button size="sm">Save</Button>\n```');
    expect(md).not.toContain('Interactive click');
    expect(md).not.toContain('Reset defaults');
    expect(md).not.toContain('Copy JSX');
    expect(md).toContain(
      `[\`Button\`](${DOCS_SITE_URL}/ui/components.md#Button), [\`ActionIcon\`](${DOCS_SITE_URL}/ui/components.md#ActionIcon)`,
    );
  });

  it('demotes headings without altering comments inside fenced code blocks', () => {
    const input = [
      '# Page',
      '',
      '## Section',
      '',
      '```bash',
      '# shell comment stays untouched',
      'pnpm add mikata',
      '```',
    ].join('\n');

    expect(demoteHeadings(input)).toBe(
      [
        '## Page',
        '',
        '### Section',
        '',
        '```bash',
        '# shell comment stays untouched',
        'pnpm add mikata',
        '```',
      ].join('\n'),
    );
  });

  it('renders structured package docs and UI component prop tables', () => {
    const pkgMd = renderPackageDocMarkdown(PACKAGE_DOCS[0]!);
    expect(pkgMd).toContain(`# ${PACKAGE_DOCS[0]!.title}`);
    expect(pkgMd).toContain('| API | Kind | Use |');

    const uiGroups = readComponentDocs(join(repoDir, 'packages/ui/src'));
    const uiMd = renderUiPropsMarkdown(uiGroups);
    expect(uiMd).toContain('# `@mikata/ui` Component Props Reference');
    expect(uiMd).toContain('### Button');
    expect(uiMd).toContain('| Prop | Type | Required | Description |');
  });
});

describe('synced LLM artifacts and Agent Skill', () => {
  it('keeps root llms.txt compact and linked to every topic bundle and route', () => {
    const llmsTxt = readFileSync(join(repoDir, 'llms.txt'), 'utf8');
    expect(Buffer.byteLength(llmsTxt, 'utf8')).toBeLessThan(25_000);
    expect(llmsTxt).toMatch(/^# Mikata\n/);
    expect(llmsTxt).toContain('## Core Mental Model');
    expect(llmsTxt).toContain(`${DOCS_SITE_URL}/llms-full.txt`);

    for (const bundle of TOPIC_BUNDLES) {
      expect(llmsTxt).toContain(`${DOCS_SITE_URL}/llms/${bundle.id}.md`);
    }

    for (const route of collectRouteNav(join(docsDir, 'src/routes'))) {
      expect(llmsTxt).toContain(`${DOCS_SITE_URL}${route.path}.md`);
    }

    for (const pkg of PACKAGE_DOCS) {
      expect(llmsTxt).toContain(`${DOCS_SITE_URL}/packages/${pkg.slug}.md`);
    }
  });

  it('keeps skills/mikata/SKILL.md and all progressive-disclosure references present', () => {
    const skillPath = join(repoDir, 'skills/mikata/SKILL.md');
    const skill = readFileSync(skillPath, 'utf8');
    expect(skill).toMatch(/^---\nname: mikata\ndescription: /);

    for (const bundle of TOPIC_BUNDLES) {
      expect(skill).toContain(`references/${bundle.id}.md`);
      const refPath = join(repoDir, 'skills/mikata/references', `${bundle.id}.md`);
      expect(existsSync(refPath), `Missing ${refPath}`).toBe(true);
      expect(readFileSync(refPath, 'utf8').length).toBeGreaterThan(1000);
    }
  });

  it('generates package READMEs while preserving hand-authored packages/kit/README.md', () => {
    const kitReadme = readFileSync(join(repoDir, 'packages/kit/README.md'), 'utf8');
    expect(kitReadme).not.toContain('Generated from apps/docs/package-docs.ts');

    for (const pkg of PACKAGE_DOCS) {
      const readmePath = join(repoDir, pkg.source, 'README.md');
      expect(existsSync(readmePath), `Missing ${readmePath}`).toBe(true);
    }
  });
});
