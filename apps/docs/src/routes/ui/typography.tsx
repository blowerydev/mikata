import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { createIcon, Check, Star } from '@mikata/icons';
import {
  Anchor,
  Blockquote,
  Code,
  ColorSwatch,
  Group,
  Kbd,
  List,
  ListItem,
  Mark,
  Text,
  ThemeIcon,
  Title,
} from '@mikata/ui';
import { CodeBlock, highlight } from '../../components/CodeBlock';
import { ComponentCardGrid } from '../../components/ComponentCardGrid';
import { componentPath } from '../../ui-catalog';

export const nav = { title: 'Typography', section: 'UI', order: 10 };

const proseExample = await highlight(
  `import { Anchor, Blockquote, Code, Kbd, Mark, Text, Title } from '@mikata/ui';

<>
  <Title order={3}>Release notes</Title>
  <Text size="sm" color="dimmed">
    Fine-grained reactivity without a virtual DOM.
  </Text>
  <p>
    Press <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd> to search, or highlight{' '}
    <Mark>breaking changes</Mark> inline with <Code>signal(0)</Code>.
  </p>
  <Anchor href="/start/introduction" underline="hover">
    Read the guide
  </Anchor>
  <Blockquote cite="— Mikata">
    Components run once to set up fine-grained reactive bindings.
  </Blockquote>
</>`,
  'tsx',
);

const listAndVisualExample = await highlight(
  `import { createIcon, Check, Star } from '@mikata/icons';
import { ColorSwatch, Group, List, ListItem, ThemeIcon } from '@mikata/ui';

<>
  <List spacing="xs" size="sm">
    <ListItem>Semantic headings and body copy</ListItem>
    <ListItem>Inline code snippets and keyboard shortcuts</ListItem>
    <ListItem>Themed icon frames and color swatches</ListItem>
  </List>

  <Group gap="xs">
    <ThemeIcon variant="filled">{createIcon(Star, { size: 15 })}</ThemeIcon>
    <ThemeIcon variant="light" color="green">{createIcon(Check, { size: 15 })}</ThemeIcon>
    <ColorSwatch color="#1d6fd1" />
    <ColorSwatch color="#12b886" />
    <ColorSwatch color="#7950f2" />
  </Group>
</>`,
  'tsx',
);

export default function TypographyPage() {
  useMeta({
    title: 'Typography - @mikata/ui',
    description: 'Use @mikata/ui Text, Title, Anchor, Code, Kbd, Mark, Blockquote, List, ThemeIcon, and ColorSwatch.',
  });

  return (
    <article>
      <h1>Typography</h1>
      <p>
        Typography components style headings, body copy, links, inline code,
        keyboard shortcuts, lists, and small visual accents using theme tokens
        for consistent scale and contrast across light and dark schemes.
      </p>

      <h2>Component gallery</h2>
      <ComponentCardGrid
        items={[
          'Text', 'Title', 'Anchor', 'Kbd', 'Code',
          'Mark', 'Blockquote', 'List', 'ThemeIcon', 'ColorSwatch',
        ]}
      />

      <h2>Headings, copy, and inline semantics</h2>
      <p>
        Pair <code>Title</code> and <code>Text</code> for structured hierarchy,
        and reach for <code>Code</code>, <code>Kbd</code>, <code>Mark</code>,{' '}
        <code>Anchor</code>, and <code>Blockquote</code> when prose needs
        semantic emphasis.
      </p>
      <div class="example-strip" style="flex-direction: column; align-items: flex-start;">
        <Title order={4}>Release notes</Title>
        <Text size="sm" color="dimmed">
          Fine-grained reactivity without a virtual DOM.
        </Text>
        <p style="margin: 0;">
          Press <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd> to search, or highlight{' '}
          <Mark>breaking changes</Mark> inline with <Code>signal(0)</Code>.
        </p>
        <Anchor href="#choosing-typography" underline="hover">
          Jump to component guide
        </Anchor>
        <Blockquote cite="— Mikata">
          Components run once to set up fine-grained reactive bindings.
        </Blockquote>
      </div>
      <CodeBlock html={proseExample} />

      <h2>Lists and visual accents</h2>
      <p>
        Use <code>List</code> with <code>ListItem</code> for spaced bullet or
        numbered lists, <code>ThemeIcon</code> for framed palette icons, and{' '}
        <code>ColorSwatch</code> for color previews.
      </p>
      <div class="example-strip" style="flex-direction: column; align-items: flex-start;">
        <List spacing="xs" size="sm">
          <ListItem>Semantic headings and body copy</ListItem>
          <ListItem>Inline code snippets and keyboard shortcuts</ListItem>
          <ListItem>Themed icon frames and color swatches</ListItem>
        </List>
        <Group gap="xs">
          <ThemeIcon variant="filled">{createIcon(Star, { size: 15 })}</ThemeIcon>
          <ThemeIcon variant="light" color="green">{createIcon(Check, { size: 15 })}</ThemeIcon>
          <ColorSwatch color="#1d6fd1" />
          <ColorSwatch color="#12b886" />
          <ColorSwatch color="#7950f2" />
        </Group>
      </div>
      <CodeBlock html={listAndVisualExample} />

      <h2>Choosing typography</h2>
      <p>
        Open any component page—such as <Link to={componentPath('Text')}>Text</Link>,{' '}
        <Link to={componentPath('Title')}>Title</Link>,{' '}
        <Link to={componentPath('Code')}>Code</Link>, or{' '}
        <Link to={componentPath('List')}>List</Link>—for interactive playgrounds
        and generated TypeScript props.
      </p>
      <table>
        <thead>
          <tr>
            <th>Need</th>
            <th>Component</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Semantic headings (<code>h1</code>–<code>h6</code>)</td>
            <td><code>Title</code></td>
          </tr>
          <tr>
            <td>Body copy, muted labels, and truncated lines</td>
            <td><code>Text</code></td>
          </tr>
          <tr>
            <td>Inline hyperlinks with theme colors</td>
            <td><code>Anchor</code></td>
          </tr>
          <tr>
            <td>Inline or block monospace code and hotkeys</td>
            <td><code>Code</code>, <code>Kbd</code></td>
          </tr>
          <tr>
            <td>Highlighted phrases and attributed quotes</td>
            <td><code>Mark</code>, <code>Blockquote</code></td>
          </tr>
          <tr>
            <td>Ordered or unordered item lists</td>
            <td><code>List</code> with <code>ListItem</code></td>
          </tr>
          <tr>
            <td>Framed icons and color chips</td>
            <td><code>ThemeIcon</code>, <code>ColorSwatch</code></td>
          </tr>
        </tbody>
      </table>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/ui/theming">Theming</Link> covers font families, heading
          scales, and color palettes.
        </li>
        <li>
          <Link to="/ui/components">All components</Link> provides a searchable
          directory of every component in <code>@mikata/ui</code>.
        </li>
      </ul>
    </article>
  );
}
