import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { createIcon, Edit, Settings } from '@mikata/icons';
import { ActionIcon, Button, ButtonGroup, CloseButton, CopyButton } from '@mikata/ui';
import { CodeBlock, highlight } from '../../components/CodeBlock';
import { ComponentChips } from '../../components/ComponentChips';
import { Playground, type PlaygroundControl } from '../../components/Playground';

export const nav = { title: 'Actions', section: 'UI', order: 9 };

const examples = await highlight(
  `import { Button, ButtonGroup } from '@mikata/ui';

<>
  <Button variant="filled">Save</Button>
  <Button variant="outline">Preview</Button>
  <Button variant="subtle">Cancel</Button>

  <Button loading>Saving</Button>
  <Button disabled>Unavailable</Button>

  <ButtonGroup>
    <Button variant="outline">Back</Button>
    <Button>Next</Button>
  </ButtonGroup>
</>`,
  'tsx',
);

const iconActionsExample = await highlight(
  `import { createIcon, Edit } from '@mikata/icons';
import { ActionIcon, Button, CloseButton, CopyButton } from '@mikata/ui';

<>
  <ActionIcon variant="subtle" aria-label="Edit">
    {createIcon(Edit, { size: 16 })}
  </ActionIcon>

  <CloseButton aria-label="Dismiss" onClick={dismiss} />

  <CopyButton value="pnpm add @mikata/ui">
    {({ copy, copied }) => (
      <Button variant="outline" size="sm" onClick={copy}>
        {copied ? 'Copied' : 'Copy install'}
      </Button>
    )}
  </CopyButton>
</>`,
  'tsx',
);

const controls = [
  { name: 'size', type: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'], default: 'md' },
  {
    name: 'variant',
    type: 'select',
    options: ['filled', 'outline', 'light', 'subtle', 'transparent'],
    default: 'filled',
  },
  {
    name: 'color',
    type: 'color',
    options: ['primary', 'gray', 'red', 'green', 'yellow', 'blue', 'cyan', 'teal', 'violet', 'pink', 'orange'],
    default: 'primary',
  },
  { name: 'label', type: 'text', default: 'Save changes' },
  { name: 'fullWidth', type: 'boolean', default: false, label: 'full width' },
  { name: 'disabled', type: 'boolean', default: false },
  { name: 'loading', type: 'boolean', default: false },
] as const satisfies readonly PlaygroundControl[];

export default function ActionsPage() {
  useMeta({
    title: 'Actions - @mikata/ui',
    description: 'Use @mikata/ui Button, ActionIcon, CloseButton, ButtonGroup, and CopyButton for user actions.',
  });

  return (
    <article>
      <h1>Actions</h1>
      <p>
        Action components render semantic <code>button</code> controls for
        primary actions, icon-only toolbars, dismiss buttons, grouped controls,
        and clipboard copy triggers.
      </p>

      <h2>Sub-groups</h2>
      <div class="component-map">
        <section class="component-group">
          <h3>Buttons</h3>
          <p>Labeled actions, grouped buttons, and unstyled interactive primitives.</p>
          <ComponentChips names={['Button', 'ButtonGroup', 'UnstyledButton']} />
        </section>
        <section class="component-group">
          <h3>Icon &amp; utility actions</h3>
          <p>Compact icon triggers, dismiss buttons, menu toggles, and copy helpers.</p>
          <ComponentChips names={['ActionIcon', 'CloseButton', 'Burger', 'CopyButton']} />
        </section>
      </div>

      <h2>Button playground</h2>
      <p>
        Tweak variant, size, color, and state controls to preview{' '}
        <code>Button</code> and generate matching JSX.
      </p>
      <Playground
        controls={controls}
        code={(props) => {
          const attrs: string[] = [];
          if (props.variant !== 'filled') attrs.push(`variant="${props.variant}"`);
          if (props.size !== 'md') attrs.push(`size="${props.size}"`);
          if (props.color !== 'primary') attrs.push(`color="${props.color}"`);
          if (props.fullWidth) attrs.push('fullWidth');
          if (props.disabled) attrs.push('disabled');
          if (props.loading) attrs.push('loading');
          return `<Button${attrs.length ? ' ' + attrs.join(' ') : ''}>${props.label}</Button>`;
        }}
        render={(props) => (
          <Button
            variant={props.variant}
            size={props.size}
            color={props.color}
            disabled={props.disabled}
            loading={props.loading}
            fullWidth={props.fullWidth}
          >
            {props.label}
          </Button>
        )}
      />

      <h2>Variants and groups</h2>
      <div class="example-strip">
        <Button variant="filled">Save</Button>
        <Button variant="outline">Preview</Button>
        <Button variant="subtle">Cancel</Button>
        <Button loading>Saving</Button>
        <Button disabled>Unavailable</Button>
        <ButtonGroup>
          <Button variant="outline">Back</Button>
          <Button>Next</Button>
        </ButtonGroup>
      </div>
      <CodeBlock html={examples} />

      <h2>Icon and copy actions</h2>
      <p>
        Use <code>ActionIcon</code> for icon-only toolbar buttons (always pass
        an <code>aria-label</code>), <code>CloseButton</code> for dismiss
        controls, and <code>CopyButton</code> for clipboard actions with timed
        feedback.
      </p>
      <div class="example-strip">
        <ActionIcon variant="subtle" aria-label="Edit">
          {createIcon(Edit, { size: 16 })}
        </ActionIcon>
        <ActionIcon variant="light" color="primary" aria-label="Settings">
          {createIcon(Settings, { size: 16 })}
        </ActionIcon>
        <CloseButton aria-label="Dismiss" />
        <CopyButton value="pnpm add @mikata/ui">
          {({ copy, copied }) => (
            <Button variant="outline" size="sm" onClick={copy}>
              {copied ? 'Copied' : 'Copy install'}
            </Button>
          )}
        </CopyButton>
      </div>
      <CodeBlock html={iconActionsExample} />

      <h2>Common props</h2>
      <p>
        See the full generated TypeScript props for{' '}
        <Link to="/ui/components#Button">Button</Link>,{' '}
        <Link to="/ui/components#ActionIcon">ActionIcon</Link>,{' '}
        <Link to="/ui/components#CloseButton">CloseButton</Link>, and{' '}
        <Link to="/ui/components#CopyButton">CopyButton</Link> in{' '}
        <Link to="/ui/components">Component props</Link>.
      </p>
      <table>
        <thead>
          <tr>
            <th>Prop</th>
            <th>Components</th>
            <th>Use</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>variant</code></td>
            <td><code>Button</code>, <code>ActionIcon</code></td>
            <td>Sets visual emphasis (<code>filled</code>, <code>outline</code>, <code>light</code>, <code>subtle</code>, <code>transparent</code>).</td>
          </tr>
          <tr>
            <td><code>size</code> / <code>color</code></td>
            <td><code>Button</code>, <code>ActionIcon</code>, <code>CloseButton</code></td>
            <td>Controls density scale and theme palette.</td>
          </tr>
          <tr>
            <td><code>loading</code> / <code>disabled</code></td>
            <td><code>Button</code>, <code>ActionIcon</code></td>
            <td>Blocks interaction and communicates async or unavailable state.</td>
          </tr>
          <tr>
            <td><code>classNames</code></td>
            <td>Components with internal slots</td>
            <td>Targets internal parts such as <code>root</code>, <code>label</code>, <code>loader</code>, or <code>icon</code>.</td>
          </tr>
        </tbody>
      </table>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/ui/feedback">Feedback</Link> covers status alerts, loaders,
          and notifications triggered by actions.
        </li>
        <li>
          <Link to="/ui/components#Button">Component props</Link> lists every
          generated prop for all button and action components.
        </li>
      </ul>
    </article>
  );
}
