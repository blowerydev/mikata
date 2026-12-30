import { signal } from '@mikata/reactivity';
import { createIcon, Edit, Settings } from '@mikata/icons';
import {
  ActionIcon,
  Alert,
  Avatar,
  Badge,
  Burger,
  Button,
  ButtonGroup,
  CloseButton,
  CopyButton,
  Group,
  Indicator,
  Loader,
  LoadingOverlay,
  Notification,
  Paper,
  Progress,
  RingProgress,
  Skeleton,
  Stack,
  Text,
  UnstyledButton,
} from '@mikata/ui';
import { Playground } from '../components/Playground';
import type { ComponentDemoSpec } from './types';

const SIZE_CTRL = { name: 'size', type: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'], default: 'md' } as const;
const COLOR_CTRL = {
  name: 'color',
  type: 'color',
  options: ['primary', 'gray', 'red', 'green', 'yellow', 'blue', 'cyan', 'teal', 'violet', 'pink', 'orange'],
  default: 'primary',
} as const;
const DISABLED_CTRL = { name: 'disabled', type: 'boolean', default: false } as const;

export const ACTIONS_FEEDBACK_DEMOS: Record<string, ComponentDemoSpec> = {
  // Actions / Buttons
  Button: {
    preview: () => (
      <Group gap="xs">
        <Button size="sm">Save</Button>
        <Button size="sm" variant="outline">Cancel</Button>
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'variant', type: 'select', options: ['filled', 'outline', 'light', 'subtle', 'transparent'], default: 'filled' },
          COLOR_CTRL,
          { name: 'label', type: 'text', default: 'Save changes' },
          { name: 'loading', type: 'boolean', default: false },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs: string[] = [];
          if (p.variant !== 'filled') attrs.push(`variant="${p.variant}"`);
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.loading) attrs.push('loading');
          if (p.disabled) attrs.push('disabled');
          return `<Button${attrs.length ? ' ' + attrs.join(' ') : ''}>${p.label}</Button>`;
        }}
        render={(p) => (
          <Button variant={p.variant} size={p.size} color={p.color} loading={p.loading} disabled={p.disabled}>
            {p.label}
          </Button>
        )}
      />
    ),
  },

  ActionIcon: {
    preview: () => (
      <Group gap="xs">
        <ActionIcon variant="filled" aria-label="Edit">{createIcon(Edit, { size: 15 })}</ActionIcon>
        <ActionIcon variant="light" aria-label="Settings">{createIcon(Settings, { size: 15 })}</ActionIcon>
        <ActionIcon variant="subtle" aria-label="Edit subtle">{createIcon(Edit, { size: 15 })}</ActionIcon>
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'variant', type: 'select', options: ['filled', 'outline', 'light', 'subtle', 'transparent'], default: 'light' },
          COLOR_CTRL,
          { name: 'loading', type: 'boolean', default: false },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs = [`variant="${p.variant}"`, 'aria-label="Settings"'];
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.loading) attrs.push('loading');
          if (p.disabled) attrs.push('disabled');
          return `<ActionIcon ${attrs.join(' ')}>{createIcon(Settings, { size: 16 })}</ActionIcon>`;
        }}
        render={(p) => (
          <ActionIcon variant={p.variant} size={p.size} color={p.color} loading={p.loading} disabled={p.disabled} aria-label="Settings">
            {createIcon(Settings, { size: 16 })}
          </ActionIcon>
        )}
      />
    ),
  },

  CloseButton: {
    preview: () => (
      <Group gap="sm">
        <CloseButton size="sm" aria-label="Close small" />
        <CloseButton size="md" aria-label="Close medium" />
        <CloseButton size="lg" aria-label="Close large" />
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[SIZE_CTRL, DISABLED_CTRL]}
        code={(p) => `<CloseButton aria-label="Dismiss"${p.size !== 'md' ? ` size="${p.size}"` : ''}${p.disabled ? ' disabled' : ''} />`}
        render={(p) => <CloseButton size={p.size} disabled={p.disabled} aria-label="Dismiss" />}
      />
    ),
  },

  ButtonGroup: {
    preview: () => (
      <ButtonGroup>
        <Button size="sm" variant="outline">Back</Button>
        <Button size="sm">Next</Button>
      </ButtonGroup>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'orientation', type: 'select', options: ['horizontal', 'vertical'], default: 'horizontal' }]}
        code={(p) => `<ButtonGroup${p.orientation !== 'horizontal' ? ` orientation="${p.orientation}"` : ''}>…</ButtonGroup>`}
        render={(p) => (
          <ButtonGroup orientation={p.orientation}>
            <Button variant="outline">Day</Button>
            <Button variant="outline">Week</Button>
            <Button>Month</Button>
          </ButtonGroup>
        )}
      />
    ),
  },

  UnstyledButton: {
    preview: () => (
      <UnstyledButton class="demo-unstyled-card">
        <Text size="sm" weight="semibold">Custom clickable surface</Text>
      </UnstyledButton>
    ),
    playground: () => {
      const [clicks, setClicks] = signal(0);
      return (
        <Playground
          controls={[DISABLED_CTRL]}
          code={(p) => `<UnstyledButton${p.disabled ? ' disabled' : ''} onClick={handleClick}>…</UnstyledButton>`}
          render={(p) => (
            <div class="demo-fields">
              <UnstyledButton class="demo-unstyled-card" disabled={p.disabled} onClick={() => setClicks((n) => n + 1)}>
                <div>
                  <Text size="sm" weight="semibold">Click this unstyled button</Text>
                  <Text size="xs" color="dimmed">{`Clicked ${clicks()} times`}</Text>
                </div>
              </UnstyledButton>
            </div>
          )}
        />
      );
    },
  },

  Burger: {
    preview: () => {
      const [opened, setOpened] = signal(false);
      return <Burger opened={opened()} onClick={() => setOpened((v) => !v)} ariaLabel="Toggle menu" />;
    },
    playground: () => {
      const [opened, setOpened] = signal(false);
      return (
        <Playground
          controls={[SIZE_CTRL, DISABLED_CTRL]}
          code={(p) => `<Burger opened={opened()} onClick={toggle}${p.size !== 'md' ? ` size="${p.size}"` : ''} ariaLabel="Toggle navigation" />`}
          render={(p) => (
            <Group gap="sm" align="center">
              <Burger opened={opened()} size={p.size} disabled={p.disabled} onClick={() => setOpened((v) => !v)} ariaLabel="Toggle navigation" />
              <Text size="sm" color="dimmed">{opened() ? 'Opened' : 'Closed'}</Text>
            </Group>
          )}
        />
      );
    },
  },

  CopyButton: {
    preview: () => (
      <CopyButton value="pnpm add @mikata/ui">
        {({ copy, copied }) => (
          <Button size="sm" variant="outline" onClick={copy}>
            {copied ? 'Copied' : 'Copy install'}
          </Button>
        )}
      </CopyButton>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'value', type: 'text', default: 'pnpm add @mikata/ui' }]}
        code={(p) => `<CopyButton value="${p.value}">{({ copy, copied }) => <Button onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>}</CopyButton>`}
        render={(p) => (
          <CopyButton value={p.value}>
            {({ copy, copied }) => (
              <Button variant={copied ? 'light' : 'outline'} color={copied ? 'green' : 'primary'} onClick={copy}>
                {copied ? 'Copied to clipboard' : `Copy "${p.value}"`}
              </Button>
            )}
          </CopyButton>
        )}
      />
    ),
  },

  // Feedback
  Loader: {
    preview: () => (
      <Group gap="md" align="center">
        <Loader size="sm" />
        <Loader size="md" color="teal" />
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[SIZE_CTRL, COLOR_CTRL]}
        code={(p) => `<Loader${p.size !== 'md' ? ` size="${p.size}"` : ''}${p.color !== 'primary' ? ` color="${p.color}"` : ''} />`}
        render={(p) => <Loader size={p.size} color={p.color} />}
      />
    ),
  },

  LoadingOverlay: {
    preview: () => (
      <div class="demo-overlay-box">
        <Paper withBorder padding="sm">
          <Text size="xs">Workspace settings</Text>
        </Paper>
        <LoadingOverlay visible />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'visible', type: 'boolean', default: true }]}
        code={(p) => `<LoadingOverlay visible={${p.visible}} />`}
        render={(p) => (
          <div class="demo-overlay-box demo-overlay-box-lg">
            <Paper withBorder padding="md">
              <Stack gap="xs">
                <Text weight="semibold">Billing profile</Text>
                <Text size="sm" color="dimmed">Toggle visible to inspect the overlay backdrop.</Text>
              </Stack>
            </Paper>
            <LoadingOverlay visible={p.visible} />
          </div>
        )}
      />
    ),
  },

  Alert: {
    preview: () => (
      <div class="demo-mini-stack">
        <Alert title="Heads up" variant="light">Theme tokens updated.</Alert>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'variant', type: 'select', options: ['light', 'filled', 'outline'], default: 'light' },
          COLOR_CTRL,
          { name: 'title', type: 'text', default: 'Build complete' },
          { name: 'closable', type: 'boolean', default: false },
        ]}
        code={(p) => {
          const attrs = [`title="${p.title}"`, `variant="${p.variant}"`];
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.closable) attrs.push('closable');
          return `<Alert ${attrs.join(' ')}>All checks passed.</Alert>`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <Alert title={p.title} variant={p.variant} color={p.color} closable={p.closable}>
              All 42 checks passed with zero regressions.
            </Alert>
          </div>
        )}
      />
    ),
  },

  Badge: {
    preview: () => (
      <Group gap="xs">
        <Badge variant="filled">Active</Badge>
        <Badge variant="light" color="green">Healthy</Badge>
        <Badge variant="outline">Beta</Badge>
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'variant', type: 'select', options: ['light', 'filled', 'outline', 'dot'], default: 'light' },
          COLOR_CTRL,
          { name: 'label', type: 'text', default: 'Stable' },
        ]}
        code={(p) => {
          const attrs: string[] = [];
          if (p.variant !== 'light') attrs.push(`variant="${p.variant}"`);
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          return `<Badge${attrs.length ? ' ' + attrs.join(' ') : ''}>${p.label}</Badge>`;
        }}
        render={(p) => <Badge variant={p.variant} size={p.size} color={p.color}>{p.label}</Badge>}
      />
    ),
  },

  Indicator: {
    preview: () => (
      <Indicator color="green" processing>
        <Avatar name="Ada Lovelace" />
      </Indicator>
    ),
    playground: () => (
      <Playground
        controls={[
          COLOR_CTRL,
          { name: 'label', type: 'text', default: '3' },
          { name: 'processing', type: 'boolean', default: false },
          { name: 'disabled', type: 'boolean', default: false },
        ]}
        code={(p) => {
          const attrs: string[] = [];
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.label) attrs.push(`label="${p.label}"`);
          if (p.processing) attrs.push('processing');
          if (p.disabled) attrs.push('disabled');
          return `<Indicator${attrs.length ? ' ' + attrs.join(' ') : ''}><Avatar name="Ada Lovelace" /></Indicator>`;
        }}
        render={(p) => (
          <Indicator color={p.color} label={p.label || undefined} processing={p.processing} disabled={p.disabled}>
            <Avatar name="Ada Lovelace" />
          </Indicator>
        )}
      />
    ),
  },

  Progress: {
    preview: () => (
      <div class="demo-mini-stack">
        <Progress value={72} striped />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          COLOR_CTRL,
          { name: 'value', type: 'number', default: 72, min: 0, max: 100, step: 5 },
          { name: 'striped', type: 'boolean', default: true },
          { name: 'animated', type: 'boolean', default: false },
        ]}
        code={(p) => {
          const attrs = [`value={${p.value}}`];
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.striped) attrs.push('striped');
          if (p.animated) attrs.push('animated');
          return `<Progress ${attrs.join(' ')} />`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <Progress value={p.value} size={p.size} color={p.color} striped={p.striped} animated={p.animated} />
          </div>
        )}
      />
    ),
  },

  RingProgress: {
    preview: () => <RingProgress size={68} thickness={7} value={76} label={<Text size="xs" weight="semibold">76%</Text>} />,
    playground: () => (
      <Playground
        controls={[
          COLOR_CTRL,
          { name: 'value', type: 'number', default: 76, min: 0, max: 100, step: 5 },
          { name: 'roundCaps', type: 'boolean', default: true },
        ]}
        code={(p) => `<RingProgress value={${p.value}} color="${p.color}"${p.roundCaps ? ' roundCaps' : ''} />`}
        render={(p) => (
          <RingProgress
            size={112}
            thickness={10}
            value={p.value}
            color={p.color}
            roundCaps={p.roundCaps}
            label={<Text size="sm" weight="bold">{`${p.value}%`}</Text>}
          />
        )}
      />
    ),
  },

  Skeleton: {
    preview: () => (
      <div class="demo-mini-stack">
        <Stack gap="xs">
          <Skeleton height="12px" width="70%" />
          <Skeleton height="12px" width="100%" />
          <Skeleton height="12px" width="45%" />
        </Stack>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[{ name: 'visible', type: 'boolean', default: true }]}
        code={(p) => `<Skeleton visible={${p.visible}} height="16px" width="70%" />`}
        render={(p) => (
          <div class="demo-fields">
            <Group gap="sm" align="center">
              <Skeleton circle height="36px" width="36px" visible={p.visible}>
                <Avatar name="Ada Lovelace" />
              </Skeleton>
              <Stack gap="xs" class="demo-flex-grow">
                <Skeleton height="14px" width="60%" visible={p.visible}>
                  <Text weight="semibold">Ada Lovelace</Text>
                </Skeleton>
                <Skeleton height="12px" width="85%" visible={p.visible}>
                  <Text size="sm" color="dimmed">Lead compiler engineer</Text>
                </Skeleton>
              </Stack>
            </Group>
          </div>
        )}
      />
    ),
  },

  Notification: {
    preview: () => (
      <div class="demo-mini-stack">
        <Notification title="Saved" color="green" withBorder withCloseButton={false}>
          Settings updated.
        </Notification>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          COLOR_CTRL,
          { name: 'title', type: 'text', default: 'Project saved' },
          { name: 'loading', type: 'boolean', default: false },
          { name: 'withBorder', type: 'boolean', default: true },
        ]}
        code={(p) => {
          const attrs = [`title="${p.title}"`];
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.loading) attrs.push('loading');
          if (p.withBorder) attrs.push('withBorder');
          return `<Notification ${attrs.join(' ')}>Changes published.</Notification>`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <Notification title={p.title} color={p.color} loading={p.loading} withBorder={p.withBorder} withCloseButton={false}>
              Your workspace configuration is now live.
            </Notification>
          </div>
        )}
      />
    ),
  },
};
