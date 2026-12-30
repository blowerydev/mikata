import { signal } from '@mikata/reactivity';
import { show } from '@mikata/runtime';
import { createIcon, Home, Search, Settings } from '@mikata/icons';
import {
  Accordion,
  Affix,
  Avatar,
  AvatarGroup,
  BackgroundImage,
  Badge,
  Breadcrumb,
  Button,
  Card,
  CardSection,
  Collapse,
  ConfirmModal,
  Drawer,
  EmptyState,
  Group,
  Highlight,
  HoverCard,
  Image,
  Menu,
  Modal,
  NavLink,
  Overlay,
  Pagination,
  Paper,
  Popover,
  SegmentedControl,
  Spoiler,
  Spotlight,
  Stack,
  Stepper,
  Table,
  Tabs,
  Text,
  Timeline,
  Tooltip,
  Tree,
  VirtualList,
} from '@mikata/ui';
import { Playground } from '../components/Playground';
import type { ComponentDemoSpec } from './types';

const SIZE_CTRL = { name: 'size', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'md' } as const;
const COLOR_CTRL = {
  name: 'color',
  type: 'color',
  options: ['primary', 'teal', 'green', 'violet', 'pink', 'orange', 'red'],
  default: 'primary',
} as const;

const SAMPLE_SVG_DATA =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='140' viewBox='0 0 320 140'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%231d6fd1'/%3E%3Cstop offset='1' stop-color='%237950f2'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='320' height='140' fill='url(%23g)'/%3E%3Ccircle cx='250' cy='38' r='44' fill='%23ffffff' fill-opacity='0.18'/%3E%3C/svg%3E";

export const DATA_NAV_OVERLAYS_DEMOS: Record<string, ComponentDemoSpec> = {
  // Data Display & Virtualization
  Table: {
    preview: () => (
      <div class="demo-mini-stack">
        <Table
          size="xs"
          withBorder
          columns={[
            { key: 'team', title: 'Team' },
            { key: 'seats', title: 'Seats', align: 'right' },
          ]}
          data={[
            { team: 'Design', seats: 12 },
            { team: 'Core', seats: 24 },
          ]}
        />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'striped', type: 'boolean', default: true },
          { name: 'highlightOnHover', type: 'boolean', default: true },
          { name: 'withBorder', type: 'boolean', default: true },
          { name: 'withColumnBorders', type: 'boolean', default: false },
        ]}
        code={(p) => {
          const attrs: string[] = [];
          if (p.striped) attrs.push('striped');
          if (p.highlightOnHover) attrs.push('highlightOnHover');
          if (p.withBorder) attrs.push('withBorder');
          if (p.withColumnBorders) attrs.push('withColumnBorders');
          return `<Table ${attrs.join(' ')} columns={columns} data={teams} />`;
        }}
        render={(p) => (
          <div class="demo-table">
            <Table
              striped={p.striped}
              highlightOnHover={p.highlightOnHover}
              withBorder={p.withBorder}
              withColumnBorders={p.withColumnBorders}
              columns={[
                { key: 'team', title: 'Team' },
                { key: 'status', title: 'Status' },
                { key: 'seats', title: 'Seats', align: 'right' },
              ]}
              data={[
                { team: 'Design', status: 'Active', seats: 12 },
                { team: 'Engineering', status: 'Active', seats: 24 },
                { team: 'Support', status: 'Trial', seats: 8 },
              ]}
            />
          </div>
        )}
      />
    ),
  },

  VirtualList: {
    preview: () => (
      <div class="demo-mini-stack">
        <VirtualList
          size={68}
          itemSize={26}
          data={['Row #1 — Design', 'Row #2 — Engineering', 'Row #3 — Docs', 'Row #4 — QA']}
          renderItem={(item) => <div class="demo-vlist-row">{item}</div>}
        />
      </div>
    ),
    playground: () => {
      const rows = Array.from({ length: 1000 }, (_, i) => `Record #${i + 1} — Windowed row`);
      return (
        <Playground
          controls={[{ name: 'overscan', type: 'number', default: 5, min: 1, max: 15 }]}
          code={(p) => `<VirtualList data={rows} size={180} itemSize={32} overscan={${p.overscan}} renderItem={(item) => <div>{item}</div>} />`}
          render={(p) => (
            <Paper withBorder padding="xs" class="demo-fields">
              <VirtualList
                data={rows}
                size={160}
                itemSize={32}
                overscan={p.overscan}
                renderItem={(item) => <div class="demo-vlist-row">{item}</div>}
              />
            </Paper>
          )}
        />
      );
    },
  },

  Tree: {
    preview: () => (
      <div class="demo-mini-stack">
        <Tree
          defaultExpanded={['src']}
          data={[
            {
              value: 'src',
              label: 'src',
              children: [
                { value: 'app', label: 'App.tsx' },
                { value: 'theme', label: 'theme.ts' },
              ],
            },
          ]}
        />
      </div>
    ),
    playground: () => {
      const [selected, setSelected] = signal('app');
      return (
        <Playground
          controls={[]}
          code={() => `<Tree data={nodes} defaultExpanded={['src']} selected={selected()} onSelect={setSelected} />`}
          render={() => (
            <div class="demo-fields">
              <Tree
                defaultExpanded={['src', 'components']}
                selected={selected()}
                onSelect={(value) => setSelected(value)}
                data={[
                  {
                    value: 'src',
                    label: 'src',
                    children: [
                      {
                        value: 'components',
                        label: 'components',
                        children: [
                          { value: 'button', label: 'Button.tsx' },
                          { value: 'modal', label: 'Modal.tsx' },
                        ],
                      },
                      { value: 'app', label: 'App.tsx' },
                    ],
                  },
                ]}
              />
              <output>Selected: {selected()}</output>
            </div>
          )}
        />
      );
    },
  },

  Card: {
    preview: () => (
      <div class="demo-mini-stack">
        <Card withBorder padding="sm" header="Customer" footer="Updated today">
          <Text size="xs" color="dimmed">12 active seats</Text>
        </Card>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'padding', type: 'select', options: ['sm', 'md', 'lg'], default: 'md' },
          { name: 'shadow', type: 'select', options: ['none', 'xs', 'sm', 'md'], default: 'sm' },
          { name: 'withBorder', type: 'boolean', default: true },
        ]}
        code={(p) => `<Card padding="${p.padding}" shadow="${p.shadow}"${p.withBorder ? ' withBorder' : ''} header="Workspace">…</Card>`}
        render={(p) => (
          <div class="demo-fields">
            <Card padding={p.padding} shadow={p.shadow} withBorder={p.withBorder} header="Acme Studio" footer="Updated 2m ago">
              <CardSection withBorder inheritPadding>
                <Group justify="space-between" align="center">
                  <Text size="sm" weight="semibold">Pro Plan</Text>
                  <Badge color="green" variant="light">Active</Badge>
                </Group>
              </CardSection>
              <Text size="sm" color="dimmed">24 team members across 3 environments.</Text>
            </Card>
          </div>
        )}
      />
    ),
  },

  EmptyState: {
    preview: () => (
      <div class="demo-mini-stack">
        <EmptyState size="sm" title="No results" description="Try another filter." />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'variant', type: 'select', options: ['default', 'subtle', 'bordered'], default: 'bordered' },
          { name: 'size', type: 'select', options: ['sm', 'md', 'lg'], default: 'md' },
        ]}
        code={(p) => `<EmptyState variant="${p.variant}" size="${p.size}" title="No projects yet" action={<Button>Create project</Button>} />`}
        render={(p) => (
          <div class="demo-fields">
            <EmptyState
              variant={p.variant}
              size={p.size}
              icon={createIcon(Search, { size: 22 })}
              title="No projects yet"
              description="Create your first Mikata project to start tracking builds."
              action={<Button size="sm">New project</Button>}
            />
          </div>
        )}
      />
    ),
  },

  Accordion: {
    preview: () => (
      <div class="demo-mini-stack">
        <Accordion
          variant="contained"
          size="xs"
          defaultValue="q1"
          items={[{ value: 'q1', label: 'No virtual DOM?', content: 'Direct DOM updates.' }]}
        />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'variant', type: 'select', options: ['default', 'contained', 'separated'], default: 'contained' },
          { name: 'multiple', type: 'boolean', default: false },
        ]}
        code={(p) => `<Accordion variant="${p.variant}"${p.multiple ? ' multiple' : ''} items={items} />`}
        render={(p) => (
          <div class="demo-fields">
            <Accordion
              variant={p.variant}
              multiple={p.multiple}
              defaultValue="reactivity"
              items={[
                { value: 'reactivity', label: 'Fine-grained reactivity', content: 'Only the exact DOM nodes reading a changed signal update.' },
                { value: 'theming', label: 'CSS token theming', content: 'Customize light and dark palettes with createTheme().' },
              ]}
            />
          </div>
        )}
      />
    ),
  },

  Timeline: {
    preview: () => (
      <Timeline
        active={1}
        bulletSize={16}
        items={[
          { title: 'Created', children: <Text size="xs" color="dimmed">PR opened</Text> },
          { title: 'Merged', children: <Text size="xs" color="dimmed">Deployed</Text> },
        ]}
      />
    ),
    playground: () => (
      <Playground
        controls={[
          COLOR_CTRL,
          { name: 'active', type: 'number', default: 1, min: 0, max: 2 },
        ]}
        code={(p) => `<Timeline active={${p.active}} color="${p.color}" items={events} />`}
        render={(p) => (
          <Timeline
            active={p.active}
            color={p.color}
            items={[
              { title: 'Branch created', children: <Text size="sm" color="dimmed">feat/ui-gallery</Text> },
              { title: 'Checks passed', children: <Text size="sm" color="dimmed">42 tests green</Text> },
              { title: 'Released', children: <Text size="sm" color="dimmed">Published to npm</Text> },
            ]}
          />
        )}
      />
    ),
  },

  Spoiler: {
    preview: () => (
      <div class="demo-mini-stack">
        <Spoiler maxHeight={34} showLabel="More" hideLabel="Less">
          <Text size="xs">Mikata compiles JSX directly to DOM operations without diffing a virtual tree, keeping runtime overhead tiny.</Text>
        </Spoiler>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'maxHeight', type: 'number', default: 48, min: 24, max: 120, step: 12 },
          { name: 'showLabel', type: 'text', default: 'Show more' },
          { name: 'hideLabel', type: 'text', default: 'Hide' },
        ]}
        code={(p) => `<Spoiler maxHeight={${p.maxHeight}} showLabel="${p.showLabel}" hideLabel="${p.hideLabel}">…</Spoiler>`}
        render={(p) => (
          <div class="demo-fields">
            <Spoiler maxHeight={p.maxHeight} showLabel={p.showLabel} hideLabel={p.hideLabel}>
              <Text size="sm">
                Mikata combines fine-grained signals with compile-time JSX templates. Components run once to create reactive bindings directly on DOM nodes, avoiding virtual DOM reconciliation and unnecessary re-renders even in large interactive dashboards.
              </Text>
            </Spoiler>
          </div>
        )}
      />
    ),
  },

  Avatar: {
    preview: () => (
      <AvatarGroup>
        <Avatar name="Ada Lovelace" color="blue" />
        <Avatar name="Grace Hopper" color="teal" />
        <Avatar name="Alan Turing" color="violet" />
      </AvatarGroup>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          COLOR_CTRL,
          { name: 'variant', type: 'select', options: ['light', 'filled', 'outline'], default: 'light' },
          { name: 'name', type: 'text', default: 'Ada Lovelace' },
        ]}
        code={(p) => `<Avatar name="${p.name}" variant="${p.variant}" size="${p.size}" color="${p.color}" />`}
        render={(p) => <Avatar name={p.name} variant={p.variant} size={p.size} color={p.color} />}
      />
    ),
  },

  Image: {
    preview: () => <Image src={SAMPLE_SVG_DATA} alt="Gradient banner" width={140} height={62} radius="md" />,
    playground: () => (
      <Playground
        controls={[
          { name: 'radius', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'md' },
          { name: 'fit', type: 'select', options: ['cover', 'contain', 'fill'], default: 'cover' },
        ]}
        code={(p) => `<Image src={url} alt="Preview" radius="${p.radius}" fit="${p.fit}" />`}
        render={(p) => <Image src={SAMPLE_SVG_DATA} alt="Sample gradient" width={260} height={116} radius={p.radius} fit={p.fit} />}
      />
    ),
  },

  BackgroundImage: {
    preview: () => (
      <BackgroundImage src={SAMPLE_SVG_DATA} radius="md" class="demo-bgimg-mini">
        <span>Hero banner</span>
      </BackgroundImage>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'radius', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'md' }]}
        code={(p) => `<BackgroundImage src={url} radius="${p.radius}">…</BackgroundImage>`}
        render={(p) => (
          <BackgroundImage src={SAMPLE_SVG_DATA} radius={p.radius} class="demo-bgimg-preview">
            <strong>Foreground content on cover image</strong>
          </BackgroundImage>
        )}
      />
    ),
  },

  Highlight: {
    preview: () => <Highlight highlight="Mikata">Build reactive apps with Mikata UI</Highlight>,
    playground: () => (
      <Playground
        controls={[
          COLOR_CTRL,
          { name: 'highlight', type: 'text', default: 'signals' },
        ]}
        code={(p) => `<Highlight highlight="${p.highlight}" color="${p.color}">Mikata uses fine-grained signals.</Highlight>`}
        render={(p) => (
          <Highlight highlight={p.highlight} color={p.color}>
            Mikata uses fine-grained signals to update only what changed.
          </Highlight>
        )}
      />
    ),
  },

  // Navigation
  Tabs: {
    preview: () => (
      <div class="demo-mini-stack">
        <Tabs
          size="xs"
          defaultValue="overview"
          items={[
            { value: 'overview', label: 'Overview', content: <Text size="xs" color="dimmed">Summary view</Text> },
            { value: 'props', label: 'Props', content: <Text size="xs" color="dimmed">Type reference</Text> },
          ]}
        />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'variant', type: 'select', options: ['default', 'outline', 'pills'], default: 'default' },
          SIZE_CTRL,
          COLOR_CTRL,
        ]}
        code={(p) => `<Tabs variant="${p.variant}" size="${p.size}" color="${p.color}" defaultValue="activity" items={items} />`}
        render={(p) => (
          <div class="demo-fields">
            <Tabs
              variant={p.variant}
              size={p.size}
              color={p.color}
              defaultValue="activity"
              items={[
                { value: 'activity', label: 'Activity', content: <Text size="sm">Recent workspace commits and deploys.</Text> },
                { value: 'members', label: 'Members', content: <Text size="sm">Manage roles and invitations.</Text> },
                { value: 'settings', label: 'Settings', content: <Text size="sm">Configure webhooks and domains.</Text> },
              ]}
            />
          </div>
        )}
      />
    ),
  },

  Menu: {
    preview: () => (
      <Menu
        size="sm"
        target={() => <Button size="sm" variant="outline">Actions ▾</Button>}
        items={[
          { label: 'Rename', onClick: () => {} },
          { label: 'Duplicate', onClick: () => {} },
        ]}
      />
    ),
    playground: () => {
      const [picked, setPicked] = signal('No action selected');
      return (
        <Playground
          controls={[SIZE_CTRL]}
          code={(p) => `<Menu size="${p.size}" target={() => <Button>Actions</Button>} items={items} />`}
          render={(p) => (
            <div class="demo-fields">
              <Menu
                size={p.size}
                target={() => <Button variant="outline">Actions</Button>}
                items={[
                  { label: 'Rename', onClick: () => setPicked('Rename') },
                  { label: 'Duplicate', onClick: () => setPicked('Duplicate') },
                  { label: 'Archive', disabled: true },
                ]}
              />
              <output>{picked()}</output>
            </div>
          )}
        />
      );
    },
  },

  Pagination: {
    preview: () => <Pagination total={5} defaultValue={2} size="xs" />,
    playground: () => {
      const [page, setPage] = signal(2);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            COLOR_CTRL,
            { name: 'total', type: 'number', default: 10, min: 3, max: 20 },
          ]}
          code={(p) => `<Pagination total={${p.total}} value={page()} onChange={setPage} size="${p.size}" color="${p.color}" />`}
          render={(p) => (
            <div class="demo-fields">
              <Pagination total={p.total} value={page()} onChange={setPage} size={p.size} color={p.color} />
              <output>Page {page()} of {p.total}</output>
            </div>
          )}
        />
      );
    },
  },

  SegmentedControl: {
    preview: () => <SegmentedControl size="xs" defaultValue="preview" data={['preview', 'code']} />,
    playground: () => {
      const [mode, setMode] = signal('preview');
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'fullWidth', type: 'boolean', default: false },
          ]}
          code={(p) => `<SegmentedControl size="${p.size}"${p.fullWidth ? ' fullWidth' : ''} data={['preview', 'code', 'props']} value={mode()} onChange={setMode} />`}
          render={(p) => (
            <div class="demo-fields">
              <SegmentedControl
                size={p.size}
                fullWidth={p.fullWidth}
                data={[
                  { value: 'preview', label: 'Preview' },
                  { value: 'code', label: 'Code' },
                  { value: 'props', label: 'Props' },
                ]}
                value={mode()}
                onChange={setMode}
              />
              <output>Active: {mode()}</output>
            </div>
          )}
        />
      );
    },
  },

  Breadcrumb: {
    preview: () => (
      <Breadcrumb
        size="xs"
        items={[
          { label: 'UI', href: '#ui' },
          { label: 'Inputs', href: '#inputs' },
          { label: 'Select' },
        ]}
      />
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'separator', type: 'text', default: '/' },
        ]}
        code={(p) => `<Breadcrumb size="${p.size}" separator="${p.separator}" items={items} />`}
        render={(p) => (
          <Breadcrumb
            size={p.size}
            separator={p.separator || '/'}
            items={[
              { label: 'Docs', href: '#docs' },
              { label: 'UI', href: '#ui' },
              { label: 'Components', href: '#components' },
              { label: 'Breadcrumb' },
            ]}
          />
        )}
      />
    ),
  },

  NavLink: {
    preview: () => (
      <div class="demo-mini-stack">
        <NavLink label="Overview" icon={createIcon(Home, { size: 14 })} active />
        <NavLink label="Settings" icon={createIcon(Settings, { size: 14 })} />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'variant', type: 'select', options: ['light', 'filled', 'subtle'], default: 'light' },
          COLOR_CTRL,
          { name: 'active', type: 'boolean', default: true },
        ]}
        code={(p) => `<NavLink label="Dashboard" variant="${p.variant}" color="${p.color}"${p.active ? ' active' : ''} />`}
        render={(p) => (
          <div class="demo-fields">
            <NavLink
              label="Dashboard"
              description="Metrics and recent deployments"
              icon={createIcon(Home, { size: 15 })}
              variant={p.variant}
              color={p.color}
              active={p.active}
            />
          </div>
        )}
      />
    ),
  },

  Stepper: {
    preview: () => (
      <div class="demo-mini-stack">
        <Stepper
          size="xs"
          active={1}
          steps={[{ label: 'Account' }, { label: 'Verify' }, { label: 'Done' }]}
        />
      </div>
    ),
    playground: () => {
      const [active, setActive] = signal(1);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            COLOR_CTRL,
            { name: 'orientation', type: 'select', options: ['horizontal', 'vertical'], default: 'horizontal' },
          ]}
          code={(p) => `<Stepper active={step()} size="${p.size}" color="${p.color}" orientation="${p.orientation}" steps={steps} />`}
          render={(p) => (
            <Stack gap="sm" class="demo-fields">
              <Stepper
                active={active()}
                onStepClick={setActive}
                allowStepClick
                size={p.size}
                color={p.color}
                orientation={p.orientation}
                steps={[
                  { label: 'Details', description: 'Project info' },
                  { label: 'Access', description: 'Invite team' },
                  { label: 'Launch', description: 'Go live' },
                ]}
              />
              <Group gap="xs">
                <Button size="xs" variant="outline" onClick={() => setActive((n) => Math.max(0, n - 1))}>Back</Button>
                <Button size="xs" onClick={() => setActive((n) => Math.min(3, n + 1))}>Next</Button>
              </Group>
            </Stack>
          )}
        />
      );
    },
  },

  // Overlays & Behavior
  Modal: {
    preview: () => (
      <div class="demo-mini-dialog">
        <div class="demo-mini-dialog-hdr"><span>Project settings</span><span>×</span></div>
        <div class="demo-mini-dialog-line" />
        <div class="demo-mini-dialog-line short" />
      </div>
    ),
    playground: () => {
      const [open, setOpen] = signal(false);
      return (
        <Playground
          controls={[
            { name: 'title', type: 'text', default: 'Project settings' },
            { name: 'size', type: 'select', options: ['xs', 'sm', 'md', 'lg'], default: 'md' },
            { name: 'centered', type: 'boolean', default: true },
          ]}
          code={(p) => `<Modal title="${p.title}" size="${p.size}"${p.centered ? ' centered' : ''} onClose={close}>…</Modal>`}
          render={(p) => (
            <div>
              <Button onClick={() => setOpen(true)}>Open modal</Button>
              {show(open, () => (
                <Modal title={p.title} size={p.size} centered={p.centered} onClose={() => setOpen(false)}>
                  <Stack gap="md">
                    <Text size="sm">Focus stays trapped inside the dialog until you press Escape or click Close.</Text>
                    <Group justify="flex-end">
                      <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
                    </Group>
                  </Stack>
                </Modal>
              ))}
            </div>
          )}
        />
      );
    },
  },

  ConfirmModal: {
    preview: () => (
      <div class="demo-mini-dialog">
        <div class="demo-mini-dialog-hdr"><span>Delete project?</span></div>
        <Group gap="xs">
          <Badge size="xs" variant="outline">Cancel</Badge>
          <Badge size="xs" color="red" variant="filled">Delete</Badge>
        </Group>
      </div>
    ),
    playground: () => {
      const [open, setOpen] = signal(false);
      const [result, setResult] = signal('Waiting…');
      return (
        <Playground
          controls={[
            { name: 'intent', type: 'select', options: ['danger', 'warning', 'default'], default: 'danger' },
            { name: 'confirmLabel', type: 'text', default: 'Delete' },
          ]}
          code={(p) => `<ConfirmModal title="Delete project?" intent="${p.intent}" confirmLabel="${p.confirmLabel}" onConfirm={remove} onCancel={close} />`}
          render={(p) => (
            <div class="demo-fields">
              <Button color={p.intent === 'danger' ? 'red' : 'primary'} onClick={() => setOpen(true)}>
                Trigger confirmation
              </Button>
              <output>{result()}</output>
              {show(open, () => (
                <ConfirmModal
                  title="Delete project?"
                  description="This permanently removes all builds and logs."
                  intent={p.intent}
                  confirmLabel={p.confirmLabel}
                  onConfirm={() => { setResult('Confirmed'); setOpen(false); }}
                  onCancel={() => { setResult('Cancelled'); setOpen(false); }}
                />
              ))}
            </div>
          )}
        />
      );
    },
  },

  Drawer: {
    preview: () => (
      <div class="demo-mini-drawer">
        <div class="demo-mini-drawer-pane">
          <div class="demo-mini-dialog-hdr"><span>Filters</span><span>×</span></div>
          <div class="demo-mini-dialog-line" />
        </div>
      </div>
    ),
    playground: () => {
      const [open, setOpen] = signal(false);
      return (
        <Playground
          controls={[
            { name: 'position', type: 'select', options: ['right', 'left', 'bottom', 'top'], default: 'right' },
            { name: 'title', type: 'text', default: 'Manage access' },
          ]}
          code={(p) => `<Drawer title="${p.title}" position="${p.position}" onClose={close}>…</Drawer>`}
          render={(p) => (
            <div>
              <Button variant="outline" onClick={() => setOpen(true)}>Open drawer</Button>
              {show(open, () => (
                <Drawer title={p.title} position={p.position} size="min(90vw, 340px)" onClose={() => setOpen(false)}>
                  <Stack gap="md">
                    <Text size="sm">Drawers slide over the viewport edge for filters and detail panels.</Text>
                    <Button onClick={() => setOpen(false)}>Done</Button>
                  </Stack>
                </Drawer>
              ))}
            </div>
          )}
        />
      );
    },
  },

  Spotlight: {
    preview: () => (
      <div class="demo-mini-dialog">
        <div class="demo-mini-dialog-hdr"><span>Search actions…</span></div>
        <div class="demo-mini-dialog-line" />
      </div>
    ),
    playground: () => {
      const [open, setOpen] = signal(false);
      const [picked, setPicked] = signal('No command run yet');
      return (
        <Playground
          controls={[{ name: 'placeholder', type: 'text', default: 'Search commands…' }]}
          code={(p) => `<Spotlight opened={open()} onClose={close} placeholder="${p.placeholder}" actions={actions} />`}
          render={(p) => (
            <div class="demo-fields">
              <Button variant="outline" onClick={() => setOpen(true)}>Open Spotlight</Button>
              <output>{picked()}</output>
              <Spotlight
                opened={open()}
                onClose={() => setOpen(false)}
                shortcut={false}
                placeholder={p.placeholder}
                actions={[
                  { id: 'home', label: 'Go to Dashboard', description: 'Return to overview', onTrigger: () => setPicked('Go to Dashboard') },
                  { id: 'theme', label: 'Switch color scheme', description: 'Toggle light/dark mode', onTrigger: () => setPicked('Switch color scheme') },
                ]}
              />
            </div>
          )}
        />
      );
    },
  },

  Popover: {
    preview: () => (
      <Popover withArrow target={<Button size="sm" variant="outline">Filters</Button>}>
        <Text size="xs">Anchored popover content</Text>
      </Popover>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'position', type: 'select', options: ['bottom', 'top', 'left', 'right'], default: 'bottom' },
          { name: 'withArrow', type: 'boolean', default: true },
        ]}
        code={(p) => `<Popover position="${p.position}"${p.withArrow ? ' withArrow' : ''} target={<Button>Filters</Button>}>…</Popover>`}
        render={(p) => (
          <Popover position={p.position} withArrow={p.withArrow} target={<Button variant="outline">Toggle popover</Button>}>
            <Stack gap="xs">
              <Text size="sm" weight="semibold">Quick filters</Text>
              <Text size="xs" color="dimmed">Click outside or press Escape to close.</Text>
            </Stack>
          </Popover>
        )}
      />
    ),
  },

  Tooltip: {
    preview: () => (
      <Tooltip label="Copy link" position="top">
        <Button size="sm" variant="subtle">Hover me</Button>
      </Tooltip>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'label', type: 'text', default: 'Copy permalink' },
          { name: 'position', type: 'select', options: ['top', 'bottom', 'left', 'right'], default: 'top' },
        ]}
        code={(p) => `<Tooltip label="${p.label}" position="${p.position}"><Button>Hover or focus</Button></Tooltip>`}
        render={(p) => (
          <Tooltip label={p.label} position={p.position}>
            <Button variant="outline">Hover or focus</Button>
          </Tooltip>
        )}
      />
    ),
  },

  HoverCard: {
    preview: () => (
      <HoverCard withArrow target={<Badge variant="light">@ada</Badge>}>
        <Text size="xs">Ada Lovelace — Core team</Text>
      </HoverCard>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'position', type: 'select', options: ['bottom', 'top', 'left', 'right'], default: 'bottom' },
          { name: 'withArrow', type: 'boolean', default: true },
        ]}
        code={(p) => `<HoverCard position="${p.position}"${p.withArrow ? ' withArrow' : ''} target={<Button variant="subtle">@ada</Button>}>…</HoverCard>`}
        render={(p) => (
          <HoverCard position={p.position} withArrow={p.withArrow} target={<Button variant="subtle">Hover @ada</Button>}>
            <Group gap="sm" align="center">
              <Avatar name="Ada Lovelace" color="blue" />
              <Stack gap="xs">
                <Text size="sm" weight="semibold">Ada Lovelace</Text>
                <Text size="xs" color="dimmed">Maintainer · @mikata/ui</Text>
              </Stack>
            </Group>
          </HoverCard>
        )}
      />
    ),
  },

  Overlay: {
    preview: () => (
      <div class="demo-overlay-box">
        <Paper withBorder padding="sm"><Text size="xs">Locked region</Text></Paper>
        <Overlay opacity={0.45} blur={2} />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'opacity', type: 'number', default: 0.5, min: 0.1, max: 0.9, step: 0.1 },
          { name: 'blur', type: 'number', default: 2, min: 0, max: 8, step: 1 },
        ]}
        code={(p) => `<Overlay opacity={${p.opacity}} blur={${p.blur}} />`}
        render={(p) => (
          <div class="demo-overlay-box demo-overlay-box-lg">
            <Paper withBorder padding="md">
              <Text size="sm">Underlying content obscured by Overlay.</Text>
            </Paper>
            <Overlay opacity={p.opacity} blur={p.blur} />
          </div>
        )}
      />
    ),
  },

  Affix: {
    preview: () => (
      <div class="demo-mini-affix">
        <Badge size="xs" variant="filled">↑ Top</Badge>
      </div>
    ),
    playground: () => {
      const [shown, setShown] = signal(false);
      return (
        <Playground
          controls={[]}
          code={() => `<Affix position={{ bottom: 20, right: 20 }}><Button>Scroll to top</Button></Affix>`}
          render={() => (
            <div class="demo-fields">
              <Button variant="outline" onClick={() => setShown((v) => !v)}>
                {shown() ? 'Hide floating Affix' : 'Show floating Affix'}
              </Button>
              {show(shown, () => (
                <Affix position={{ bottom: 20, right: 20 }}>
                  <Button size="sm" onClick={() => setShown(false)}>Floating Affix ×</Button>
                </Affix>
              ))}
            </div>
          )}
        />
      );
    },
  },

  Collapse: {
    preview: () => (
      <Paper withBorder padding="xs">
        <Text size="xs">Smooth height transition</Text>
      </Paper>
    ),
    playground: () => {
      const [opened, setOpened] = signal(true);
      return (
        <Playground
          controls={[{ name: 'duration', type: 'number', default: 200, min: 50, max: 600, step: 50 }]}
          code={(p) => `<Collapse in={opened()} duration={${p.duration}}>…</Collapse>`}
          render={(p) => (
            <Stack gap="sm" class="demo-fields">
              <Button size="sm" variant="outline" onClick={() => setOpened((v) => !v)}>
                {opened() ? 'Collapse content' : 'Expand content'}
              </Button>
              <Collapse in={opened()} duration={p.duration}>
                <Paper withBorder padding="sm">
                  <Text size="sm">Collapse animates height smoothly whenever its `in` signal toggles.</Text>
                </Paper>
              </Collapse>
            </Stack>
          )}
        />
      );
    },
  },
};
