import { createIcon, Check, Star } from '@mikata/icons';
import {
  Anchor,
  AppShell,
  AspectRatio,
  Blockquote,
  Box,
  Center,
  Code,
  ColorSwatch,
  Container,
  Divider,
  Flex,
  Grid,
  GridCol,
  Group,
  Kbd,
  List,
  ListItem,
  Mark,
  Paper,
  ScrollArea,
  SimpleGrid,
  Space,
  Stack,
  Text,
  ThemeIcon,
  Title,
  VisuallyHidden,
} from '@mikata/ui';
import { Playground } from '../components/Playground';
import type { ComponentDemoSpec } from './types';

const SIZE_CTRL = { name: 'size', type: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'], default: 'md' } as const;
const COLOR_CTRL = {
  name: 'color',
  type: 'color',
  options: ['primary', 'teal', 'green', 'violet', 'pink', 'orange', 'red'],
  default: 'primary',
} as const;

const cell = (label: string) => <div class="demo-layout-cell">{label}</div>;
// Called from a prop, so the content is built once AppShell runs and can hydrate.
const appShellSection = (size: number, label: string) => ({
  size,
  children: <div class="demo-appshell-slot">{label}</div>,
});

export const LAYOUT_TYPOGRAPHY_DEMOS: Record<string, ComponentDemoSpec> = {
  // Layout
  Box: {
    preview: () => <Box class="demo-layout-box"><span>Box surface</span></Box>,
    playground: () => (
      <Playground
        controls={[{ name: 'component', type: 'select', options: ['div', 'section', 'article'], default: 'div' }]}
        code={(p) => `<Box component="${p.component}"><span>Content</span></Box>`}
        render={(p) => <Box component={p.component} class="demo-layout-box"><span>Rendered as &lt;{p.component}&gt;</span></Box>}
      />
    ),
  },

  Stack: {
    preview: () => (
      <div class="demo-mini-stack">
        <Stack gap="xs">
          {cell('1')}
          {cell('2')}
          {cell('3')}
        </Stack>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'gap', type: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'], default: 'sm' },
          { name: 'align', type: 'select', options: ['stretch', 'flex-start', 'center', 'flex-end'], default: 'stretch' },
        ]}
        code={(p) => `<Stack gap="${p.gap}"${p.align !== 'stretch' ? ` align="${p.align}"` : ''}>…</Stack>`}
        render={(p) => (
          <div class="demo-fields">
            <Stack gap={p.gap} align={p.align}>
              {cell('Header')}
              {cell('Body')}
              {cell('Footer')}
            </Stack>
          </div>
        )}
      />
    ),
  },

  Group: {
    preview: () => (
      <Group gap="xs">
        {cell('1')}
        {cell('2')}
        {cell('3')}
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'gap', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'sm' },
          { name: 'justify', type: 'select', options: ['flex-start', 'center', 'space-between', 'flex-end'], default: 'flex-start' },
          { name: 'grow', type: 'boolean', default: false },
        ]}
        code={(p) => `<Group gap="${p.gap}" justify="${p.justify}"${p.grow ? ' grow' : ''}>…</Group>`}
        render={(p) => (
          <div class="demo-fields">
            <Group gap={p.gap} justify={p.justify} grow={p.grow}>
              {cell('One')}
              {cell('Two')}
              {cell('Three')}
            </Group>
          </div>
        )}
      />
    ),
  },

  Grid: {
    preview: () => (
      <div class="demo-mini-stack">
        <Grid gap="xs">
          <GridCol span={4}>{cell('4')}</GridCol>
          <GridCol span={8}>{cell('8')}</GridCol>
        </Grid>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'gap', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'sm' },
          { name: 'leftSpan', type: 'number', default: 4, min: 2, max: 10 },
        ]}
        code={(p) => `<Grid gap="${p.gap}"><GridCol span={${p.leftSpan}}>…</GridCol><GridCol span={${12 - p.leftSpan}}>…</GridCol></Grid>`}
        render={(p) => (
          <div class="demo-fields">
            <Grid gap={p.gap}>
              <GridCol span={p.leftSpan}>{cell(`span=${p.leftSpan}`)}</GridCol>
              <GridCol span={12 - p.leftSpan}>{cell(`span=${12 - p.leftSpan}`)}</GridCol>
            </Grid>
          </div>
        )}
      />
    ),
  },

  Flex: {
    preview: () => (
      <Flex gap="xs" align="center">
        {cell('A')}
        {cell('B')}
        {cell('C')}
      </Flex>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'direction', type: 'select', options: ['row', 'column', 'row-reverse'], default: 'row' },
          { name: 'gap', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'sm' },
          { name: 'justify', type: 'select', options: ['flex-start', 'center', 'space-between'], default: 'flex-start' },
        ]}
        code={(p) => `<Flex direction="${p.direction}" gap="${p.gap}" justify="${p.justify}">…</Flex>`}
        render={(p) => (
          <div class="demo-fields">
            <Flex direction={p.direction} gap={p.gap} justify={p.justify}>
              {cell('1')}
              {cell('2')}
              {cell('3')}
            </Flex>
          </div>
        )}
      />
    ),
  },

  SimpleGrid: {
    preview: () => (
      <div class="demo-mini-stack">
        <SimpleGrid cols={3} spacing="xs">
          {cell('1')}
          {cell('2')}
          {cell('3')}
        </SimpleGrid>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'cols', type: 'number', default: 3, min: 1, max: 4 },
          { name: 'spacing', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'sm' },
        ]}
        code={(p) => `<SimpleGrid cols={${p.cols}} spacing="${p.spacing}">…</SimpleGrid>`}
        render={(p) => (
          <div class="demo-fields">
            <SimpleGrid cols={p.cols} spacing={p.spacing}>
              {cell('1')}
              {cell('2')}
              {cell('3')}
              {cell('4')}
              {cell('5')}
              {cell('6')}
            </SimpleGrid>
          </div>
        )}
      />
    ),
  },

  Container: {
    preview: () => (
      <div class="demo-mini-stack">
        <Container size="xs" class="demo-layout-box"><span>Centered container</span></Container>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'fluid', type: 'boolean', default: false },
        ]}
        code={(p) => `<Container size="${p.size}"${p.fluid ? ' fluid' : ''}>…</Container>`}
        render={(p) => (
          <div class="demo-fields">
            <Container size={p.size} fluid={p.fluid} class="demo-layout-box">
              <span>Constrained content ({p.fluid ? 'fluid' : p.size})</span>
            </Container>
          </div>
        )}
      />
    ),
  },

  Center: {
    preview: () => (
      <Center class="demo-layout-box"><span>Centered item</span></Center>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'inline', type: 'boolean', default: false }]}
        code={(p) => `<Center${p.inline ? ' inline' : ''}><span>Centered</span></Center>`}
        render={(p) => (
          <Center inline={p.inline} class="demo-layout-box">
            <span>Centered horizontally &amp; vertically</span>
          </Center>
        )}
      />
    ),
  },

  AspectRatio: {
    preview: () => (
      <div class="demo-aspect-mini">
        <AspectRatio ratio={16 / 9}>
          <div class="demo-layout-cell">16:9</div>
        </AspectRatio>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'ratio', type: 'select', options: ['16/9', '4/3', '1/1'], default: '16/9' }]}
        code={(p) => `<AspectRatio ratio={${p.ratio}}>…</AspectRatio>`}
        render={(p) => {
          const val = p.ratio === '4/3' ? 4 / 3 : p.ratio === '1/1' ? 1 : 16 / 9;
          return (
            <div class="demo-aspect-preview">
              <AspectRatio ratio={val}>
                <div class="demo-layout-cell">{p.ratio} frame</div>
              </AspectRatio>
            </div>
          );
        }}
      />
    ),
  },

  Paper: {
    preview: () => (
      <Paper withBorder shadow="sm" padding="sm">
        <Text size="xs">Elevated surface</Text>
      </Paper>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'padding', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'md' },
          { name: 'shadow', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'sm' },
          { name: 'radius', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'md' },
          { name: 'withBorder', type: 'boolean', default: true },
        ]}
        code={(p) => `<Paper padding="${p.padding}" shadow="${p.shadow}" radius="${p.radius}"${p.withBorder ? ' withBorder' : ''}>…</Paper>`}
        render={(p) => (
          <Paper padding={p.padding} shadow={p.shadow} radius={p.radius} withBorder={p.withBorder}>
            <Text size="sm">Paper groups related UI elements on a clean surface.</Text>
          </Paper>
        )}
      />
    ),
  },

  Divider: {
    preview: () => (
      <div class="demo-mini-stack">
        <Divider label="or continue with" labelPosition="center" />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'label', type: 'text', default: 'Section break' },
          { name: 'labelPosition', type: 'select', options: ['left', 'center', 'right'], default: 'center' },
        ]}
        code={(p) => `<Divider${p.label ? ` label="${p.label}" labelPosition="${p.labelPosition}"` : ''} />`}
        render={(p) => (
          <div class="demo-fields">
            <Divider label={p.label || undefined} labelPosition={p.labelPosition} />
          </div>
        )}
      />
    ),
  },

  Space: {
    preview: () => (
      <div class="demo-mini-stack">
        {cell('Top')}
        <Space h="sm" />
        {cell('Bottom')}
      </div>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'h', type: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'], default: 'md' }]}
        code={(p) => `<Space h="${p.h}" />`}
        render={(p) => (
          <div class="demo-fields">
            {cell('Above')}
            <Space h={p.h} />
            {cell('Below')}
          </div>
        )}
      />
    ),
  },

  VisuallyHidden: {
    preview: () => (
      <Group gap="xs" align="center">
        <Text size="xs" color="dimmed">SR-only label rendered invisibly</Text>
        <VisuallyHidden>Accessible screen reader label</VisuallyHidden>
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'label', type: 'text', default: 'Open account menu' }]}
        code={(p) => `<button><VisuallyHidden>${p.label}</VisuallyHidden>☰</button>`}
        render={(p) => (
          <Paper withBorder padding="sm">
            <Text size="sm">{`Visible icon paired with hidden text: "${p.label}"`}</Text>
            <VisuallyHidden>{p.label}</VisuallyHidden>
          </Paper>
        )}
      />
    ),
  },

  AppShell: {
    preview: () => (
      <div class="demo-appshell-mini">
        <div class="demo-appshell-hdr">Header</div>
        <div class="demo-appshell-body">
          <div class="demo-appshell-nav">Nav</div>
          <div class="demo-appshell-main">Main</div>
        </div>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'padding', type: 'select', options: ['xs', 'sm', 'md'], default: 'sm' }]}
        code={(p) => `<AppShell header={{ size: 40, children: <Header /> }} navbar={{ size: 120, children: <Nav /> }} padding="${p.padding}"><Main /></AppShell>`}
        render={(p) => (
          <div class="demo-appshell-frame">
            <AppShell
              header={appShellSection(36, 'Header')}
              navbar={appShellSection(100, 'Navbar')}
              padding={p.padding}
            >
              <div class="demo-appshell-slot">Main content area</div>
            </AppShell>
          </div>
        )}
      />
    ),
  },

  ScrollArea: {
    preview: () => (
      <div class="demo-mini-stack">
        <ScrollArea height={64}>
          <Stack gap="xs">
            <Text size="xs">Item 1 — Scrollable list</Text>
            <Text size="xs">Item 2 — Custom scrollbars</Text>
            <Text size="xs">Item 3 — Smooth overflow</Text>
            <Text size="xs">Item 4 — Keeps layout tidy</Text>
          </Stack>
        </ScrollArea>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'type', type: 'select', options: ['auto', 'always', 'hover', 'scroll'], default: 'auto' }]}
        code={(p) => `<ScrollArea height={140} type="${p.type}">…</ScrollArea>`}
        render={(p) => (
          <Paper withBorder padding="xs" class="demo-fields">
            <ScrollArea height={120} type={p.type}>
              <Stack gap="xs">
                {Array.from({ length: 10 }, (_, i) => (
                  <Text size="sm">{`Activity log entry #${i + 1}`}</Text>
                ))}
              </Stack>
            </ScrollArea>
          </Paper>
        )}
      />
    ),
  },

  // Typography
  Text: {
    preview: () => (
      <Stack gap="xs">
        <Text size="sm" weight="semibold">Primary body copy</Text>
        <Text size="xs" color="dimmed">Secondary muted helper text</Text>
      </Stack>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'weight', type: 'select', options: ['normal', 'medium', 'semibold', 'bold'], default: 'normal' },
          { name: 'color', type: 'select', options: ['inherit', 'dimmed', 'primary', 'green', 'red'], default: 'inherit' },
        ]}
        code={(p) => `<Text size="${p.size}" weight="${p.weight}"${p.color !== 'inherit' ? ` color="${p.color}"` : ''}>Fine-grained reactivity</Text>`}
        render={(p) => <Text size={p.size} weight={p.weight} color={p.color}>Fine-grained reactivity without a virtual DOM.</Text>}
      />
    ),
  },

  Title: {
    preview: () => <Title order={4}>Section Heading</Title>,
    playground: () => (
      <Playground
        controls={[{ name: 'order', type: 'select', options: ['1', '2', '3', '4', '5', '6'], default: '2' }]}
        code={(p) => `<Title order={${p.order}}>Heading level ${p.order}</Title>`}
        render={(p) => <Title order={Number(p.order) as 1 | 2 | 3 | 4 | 5 | 6}>{`Heading level ${p.order}`}</Title>}
      />
    ),
  },

  Anchor: {
    preview: () => <Anchor href="#anchor-demo" underline="hover">Read the docs →</Anchor>,
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'underline', type: 'select', options: ['hover', 'always', 'never'], default: 'hover' },
        ]}
        code={(p) => `<Anchor href="/start/introduction" size="${p.size}" underline="${p.underline}">Getting started</Anchor>`}
        render={(p) => <Anchor href="#anchor-demo" size={p.size} underline={p.underline}>Getting started guide</Anchor>}
      />
    ),
  },

  Kbd: {
    preview: () => (
      <Group gap="xs" align="center">
        <Kbd>Ctrl</Kbd>
        <Text size="xs" color="dimmed">+</Text>
        <Kbd>K</Kbd>
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[SIZE_CTRL]}
        code={(p) => `<Kbd size="${p.size}">⌘</Kbd> + <Kbd size="${p.size}">K</Kbd>`}
        render={(p) => (
          <Group gap="xs" align="center">
            <Kbd size={p.size}>⌘</Kbd>
            <span>+</span>
            <Kbd size={p.size}>K</Kbd>
          </Group>
        )}
      />
    ),
  },

  Code: {
    preview: () => <Code>signal(0)</Code>,
    playground: () => (
      <Playground
        controls={[
          COLOR_CTRL,
          { name: 'block', type: 'boolean', default: false },
        ]}
        code={(p) => `<Code${p.block ? ' block' : ''}${p.color !== 'primary' ? ` color="${p.color}"` : ''}>const [n, setN] = signal(0);</Code>`}
        render={(p) => <Code block={p.block} color={p.color}>const [count, setCount] = signal(0);</Code>}
      />
    ),
  },

  Mark: {
    preview: () => <span>Highlight <Mark>key phrases</Mark> inline</span>,
    playground: () => (
      <Playground
        controls={[COLOR_CTRL]}
        code={(p) => `<Mark color="${p.color}">highlighted phrase</Mark>`}
        render={(p) => <span>Use Mark to emphasize a <Mark color={p.color}>highlighted phrase</Mark> in prose.</span>}
      />
    ),
  },

  Blockquote: {
    preview: () => <Blockquote cite="— Mikata">Direct DOM updates, zero VDOM.</Blockquote>,
    playground: () => (
      <Playground
        controls={[
          COLOR_CTRL,
          { name: 'cite', type: 'text', default: '— Mikata Architecture' },
        ]}
        code={(p) => `<Blockquote color="${p.color}" cite="${p.cite}">…</Blockquote>`}
        render={(p) => (
          <div class="demo-fields">
            <Blockquote color={p.color} cite={p.cite}>
              Components run once to set up fine-grained reactive bindings.
            </Blockquote>
          </div>
        )}
      />
    ),
  },

  List: {
    preview: () => (
      <List size="xs" spacing="xs">
        <ListItem>Zero virtual DOM</ListItem>
        <ListItem>Built-in SSR &amp; hydration</ListItem>
      </List>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'type', type: 'select', options: ['unordered', 'ordered'], default: 'unordered' },
          SIZE_CTRL,
        ]}
        code={(p) => `<List type="${p.type}" size="${p.size}"><ListItem>…</ListItem></List>`}
        render={(p) => (
          <List type={p.type} size={p.size} spacing="xs">
            <ListItem>Install @mikata/ui and import styles.css</ListItem>
            <ListItem>Wrap app chrome in ThemeProvider</ListItem>
            <ListItem>Compose accessible controls with model()</ListItem>
          </List>
        )}
      />
    ),
  },

  ThemeIcon: {
    preview: () => (
      <Group gap="xs">
        <ThemeIcon variant="filled">{createIcon(Star, { size: 15 })}</ThemeIcon>
        <ThemeIcon variant="light" color="green">{createIcon(Check, { size: 15 })}</ThemeIcon>
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          COLOR_CTRL,
          { name: 'variant', type: 'select', options: ['filled', 'light', 'outline', 'default'], default: 'light' },
        ]}
        code={(p) => `<ThemeIcon variant="${p.variant}" size="${p.size}" color="${p.color}">{createIcon(Star)}</ThemeIcon>`}
        render={(p) => (
          <ThemeIcon variant={p.variant} size={p.size} color={p.color}>
            {createIcon(Star, { size: 16 })}
          </ThemeIcon>
        )}
      />
    ),
  },

  ColorSwatch: {
    preview: () => (
      <Group gap="xs">
        <ColorSwatch color="#1d6fd1" />
        <ColorSwatch color="#12b886" />
        <ColorSwatch color="#7950f2" />
        <ColorSwatch color="#e64980" />
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'size', type: 'number', default: 28, min: 16, max: 48, step: 4 },
          { name: 'withShadow', type: 'boolean', default: true },
        ]}
        code={(p) => `<ColorSwatch color="#1d6fd1" size={${p.size}}${p.withShadow ? ' withShadow' : ''} />`}
        render={(p) => (
          <Group gap="sm">
            <ColorSwatch color="#1d6fd1" size={p.size} withShadow={p.withShadow} />
            <ColorSwatch color="#12b886" size={p.size} withShadow={p.withShadow} />
            <ColorSwatch color="#7950f2" size={p.size} withShadow={p.withShadow} />
            <ColorSwatch color="#fd7e14" size={p.size} withShadow={p.withShadow} />
          </Group>
        )}
      />
    ),
  },
};
