import { signal } from '@mikata/reactivity';
import { createIcon, Search, User } from '@mikata/icons';
import {
  Autocomplete,
  Button,
  Calendar,
  Checkbox,
  CheckboxGroup,
  Chip,
  ChipGroup,
  DateInput,
  DatePicker,
  DatePickerInput,
  Dropzone,
  Fieldset,
  FileButton,
  FileInput,
  Group,
  Input,
  MonthPicker,
  MonthPickerInput,
  MultiSelect,
  NumberInput,
  PasswordInput,
  PinInput,
  Radio,
  RadioGroup,
  RangeSlider,
  Rating,
  Select,
  Slider,
  Stack,
  Switch,
  TagsInput,
  Textarea,
  TextInput,
  TimeInput,
  YearPicker,
  YearPickerInput,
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
const DISABLED_CTRL = { name: 'disabled', type: 'boolean', default: false } as const;

const ROLE_OPTIONS = [
  { value: 'reader', label: 'Reader' },
  { value: 'editor', label: 'Editor' },
  { value: 'admin', label: 'Admin' },
];

const FRAMEWORK_LIST = ['Mikata', 'TypeScript', 'Vite', 'Vitest', 'CSS Tokens', 'SSR'];

const SAMPLE_DATE = new Date(2026, 11, 29);

export const INPUT_DEMOS: Record<string, ComponentDemoSpec> = {
  Input: {
    preview: () => (
      <div class="demo-mini-stack">
        <Input placeholder="Search workspaces…" size="sm" leftSection={createIcon(Search, { size: 14 })} />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'placeholder', type: 'text', default: 'Search workspaces…' },
          { name: 'invalid', type: 'boolean', default: false },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs = [`placeholder="${p.placeholder}"`];
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.invalid) attrs.push('invalid');
          if (p.disabled) attrs.push('disabled');
          return `<Input ${attrs.join(' ')} />`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <Input
              size={p.size}
              placeholder={p.placeholder}
              invalid={p.invalid}
              disabled={p.disabled}
              leftSection={createIcon(Search, { size: 15 })}
            />
          </div>
        )}
      />
    ),
  },

  TextInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <TextInput label="Workspace name" placeholder="Acme Studio" size="sm" required />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'label', type: 'text', default: 'Workspace name' },
          { name: 'description', type: 'text', default: 'Shown in your team URL.' },
          { name: 'placeholder', type: 'text', default: 'Acme Studio' },
          { name: 'error', type: 'text', default: '' },
          { name: 'required', type: 'boolean', default: true },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs: string[] = [];
          if (p.label) attrs.push(`label="${p.label}"`);
          if (p.description) attrs.push(`description="${p.description}"`);
          if (p.placeholder) attrs.push(`placeholder="${p.placeholder}"`);
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.error) attrs.push(`error="${p.error}"`);
          if (p.required) attrs.push('required');
          if (p.disabled) attrs.push('disabled');
          return `<TextInput ${attrs.join(' ')} />`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <TextInput
              size={p.size}
              label={p.label}
              description={p.description}
              placeholder={p.placeholder}
              error={p.error || undefined}
              required={p.required}
              disabled={p.disabled}
            />
          </div>
        )}
      />
    ),
    examples: [
      {
        title: 'Left icon & validation error',
        description: 'Attach `leftSection` or `rightSection` for icons and pass `error` for inline validation.',
        render: () => (
          <Stack gap="sm">
            <TextInput
              label="Username"
              defaultValue="ada"
              leftSection={createIcon(User, { size: 15 })}
            />
            <TextInput
              label="Work email"
              type="email"
              defaultValue="ada@"
              error="Enter a complete email address."
              aria-invalid
            />
          </Stack>
        ),
        code: `<TextInput label="Username" leftSection={createIcon(User, { size: 15 })} />
<TextInput label="Work email" type="email" error="Enter a complete email address." />`,
      },
    ],
  },

  Textarea: {
    preview: () => (
      <div class="demo-mini-stack">
        <Textarea label="Release notes" placeholder="Summarize changes…" rows={2} size="sm" />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'label', type: 'text', default: 'Release notes' },
          { name: 'rows', type: 'number', default: 3, min: 2, max: 8 },
          { name: 'autosize', type: 'boolean', default: false },
          { name: 'error', type: 'text', default: '' },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs = [`label="${p.label}"`];
          if (p.rows !== 3) attrs.push(`rows={${p.rows}}`);
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.autosize) attrs.push('autosize');
          if (p.error) attrs.push(`error="${p.error}"`);
          if (p.disabled) attrs.push('disabled');
          return `<Textarea ${attrs.join(' ')} />`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <Textarea
              label={p.label}
              placeholder="Write a short summary…"
              size={p.size}
              rows={p.rows}
              autosize={p.autosize}
              error={p.error || undefined}
              disabled={p.disabled}
            />
          </div>
        )}
      />
    ),
  },

  PasswordInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <PasswordInput label="Password" defaultValue="mikata-2026" size="sm" />
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          { name: 'label', type: 'text', default: 'Password' },
          { name: 'description', type: 'text', default: 'At least 10 characters.' },
          { name: 'error', type: 'text', default: '' },
          { name: 'required', type: 'boolean', default: true },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs = [`label="${p.label}"`];
          if (p.description) attrs.push(`description="${p.description}"`);
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.error) attrs.push(`error="${p.error}"`);
          if (p.required) attrs.push('required');
          if (p.disabled) attrs.push('disabled');
          return `<PasswordInput ${attrs.join(' ')} />`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <PasswordInput
              label={p.label}
              description={p.description}
              defaultValue="mikata-2026!"
              size={p.size}
              error={p.error || undefined}
              required={p.required}
              disabled={p.disabled}
            />
          </div>
        )}
      />
    ),
  },

  NumberInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <NumberInput label="Team seats" defaultValue={12} min={1} max={100} size="sm" />
      </div>
    ),
    playground: () => {
      const [val, setVal] = signal(12);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Team seats' },
            { name: 'min', type: 'number', default: 1, min: 0, max: 50 },
            { name: 'max', type: 'number', default: 50, min: 1, max: 500 },
            { name: 'step', type: 'number', default: 1, min: 1, max: 10 },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`, `min={${p.min}}`, `max={${p.max}}`];
            if (p.step !== 1) attrs.push(`step={${p.step}}`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.disabled) attrs.push('disabled');
            return `<NumberInput ${attrs.join(' ')} onValueChange={setSeats} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <NumberInput
                label={p.label}
                size={p.size}
                min={p.min}
                max={p.max}
                step={p.step}
                value={val()}
                disabled={p.disabled}
                onValueChange={setVal}
              />
              <output>Value: {val()}</output>
            </div>
          )}
        />
      );
    },
  },

  PinInput: {
    preview: () => <PinInput length={4} defaultValue="482" size="sm" />,
    playground: () => {
      const [codeVal, setCodeVal] = signal('482');
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'length', type: 'number', default: 6, min: 4, max: 8 },
            { name: 'type', type: 'select', options: ['number', 'alphanumeric'], default: 'number' },
            { name: 'mask', type: 'boolean', default: false },
            { name: 'error', type: 'boolean', default: false },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`length={${p.length}}`];
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.type !== 'number') attrs.push(`type="${p.type}"`);
            if (p.mask) attrs.push('mask');
            if (p.error) attrs.push('error');
            if (p.disabled) attrs.push('disabled');
            return `<PinInput ${attrs.join(' ')} onComplete={verifyCode} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <PinInput
                length={p.length}
                size={p.size}
                type={p.type}
                mask={p.mask}
                error={p.error}
                disabled={p.disabled}
                defaultValue="482"
                onChange={setCodeVal}
              />
              <output>Entered: {codeVal() || '—'}</output>
            </div>
          )}
        />
      );
    },
  },

  Checkbox: {
    preview: () => (
      <Stack gap="xs">
        <Checkbox label="Email notifications" defaultChecked size="sm" />
        <Checkbox label="Weekly digest" size="sm" />
      </Stack>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          COLOR_CTRL,
          { name: 'label', type: 'text', default: 'Send deploy notifications' },
          { name: 'description', type: 'text', default: 'Only for production builds.' },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs = [`label="${p.label}"`];
          if (p.description) attrs.push(`description="${p.description}"`);
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.disabled) attrs.push('disabled');
          return `<Checkbox ${attrs.join(' ')} defaultChecked />`;
        }}
        render={(p) => (
          <Checkbox
            label={p.label}
            description={p.description}
            size={p.size}
            color={p.color}
            disabled={p.disabled}
            defaultChecked
          />
        )}
      />
    ),
    examples: [
      {
        title: 'CheckboxGroup',
        description: 'Manage a set of related boolean choices with a shared `value` array.',
        render: () => {
          const [channels, setChannels] = signal<string[]>(['email', 'slack']);
          return (
            <div class="demo-fields">
              <CheckboxGroup
                label="Alert channels"
                value={channels()}
                onChange={setChannels}
                options={[
                  { value: 'email', label: 'Email' },
                  { value: 'slack', label: 'Slack' },
                  { value: 'webhook', label: 'Webhook' },
                ]}
              />
              <output>Selected: {channels().join(', ') || 'none'}</output>
            </div>
          );
        },
        code: `<CheckboxGroup
  label="Alert channels"
  value={channels()}
  onChange={setChannels}
  options={[
    { value: 'email', label: 'Email' },
    { value: 'slack', label: 'Slack' },
    { value: 'webhook', label: 'Webhook' },
  ]}
/>`,
      },
    ],
  },

  Radio: {
    preview: () => (
      <RadioGroup
        defaultValue="pro"
        size="sm"
        options={[
          { value: 'starter', label: 'Starter' },
          { value: 'pro', label: 'Pro' },
        ]}
      />
    ),
    playground: () => {
      const [plan, setPlan] = signal('pro');
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            COLOR_CTRL,
            { name: 'orientation', type: 'select', options: ['vertical', 'horizontal'], default: 'vertical' },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = ['label="Plan"'];
            if (p.orientation !== 'vertical') attrs.push(`orientation="${p.orientation}"`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
            if (p.disabled) attrs.push('disabled');
            return `<RadioGroup ${attrs.join(' ')} value={plan()} onChange={setPlan} options={plans} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <RadioGroup
                label="Plan"
                size={p.size}
                color={p.color}
                orientation={p.orientation}
                disabled={p.disabled}
                value={plan()}
                onChange={setPlan}
                options={[
                  { value: 'starter', label: 'Starter' },
                  { value: 'pro', label: 'Pro' },
                  { value: 'enterprise', label: 'Enterprise' },
                ]}
              />
              <output>Selected: {plan()}</output>
            </div>
          )}
        />
      );
    },
    examples: [
      {
        title: 'Standalone Radio',
        description: 'Use individual `Radio` inputs when building custom card-style radio groups.',
        render: () => (
          <Group gap="md">
            <Radio name="demo-radio" value="a" label="Option A" defaultChecked />
            <Radio name="demo-radio" value="b" label="Option B" />
          </Group>
        ),
        code: `<Radio name="choice" value="a" label="Option A" defaultChecked />
<Radio name="choice" value="b" label="Option B" />`,
      },
    ],
  },

  Switch: {
    preview: () => <Switch label="Auto-deploy" defaultChecked size="sm" />,
    playground: () => {
      const [on, setOn] = signal(true);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            COLOR_CTRL,
            { name: 'label', type: 'text', default: 'Automatic deploys' },
            { name: 'description', type: 'text', default: 'Deploy every push to main.' },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`];
            if (p.description) attrs.push(`description="${p.description}"`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
            if (p.disabled) attrs.push('disabled');
            return `<Switch ${attrs.join(' ')} checked={enabled()} onChange={...} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <Switch
                label={p.label}
                description={p.description}
                size={p.size}
                color={p.color}
                disabled={p.disabled}
                checked={on()}
                onChange={(e) => setOn(e.currentTarget.checked)}
              />
              <output>Status: {on() ? 'Enabled' : 'Paused'}</output>
            </div>
          )}
        />
      );
    },
  },

  Select: {
    preview: () => (
      <div class="demo-mini-stack">
        <Select label="Role" data={ROLE_OPTIONS} defaultValue="editor" size="sm" />
      </div>
    ),
    playground: () => {
      const [role, setRole] = signal('editor');
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Team role' },
            { name: 'error', type: 'text', default: '' },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`];
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.error) attrs.push(`error="${p.error}"`);
            if (p.disabled) attrs.push('disabled');
            return `<Select ${attrs.join(' ')} data={roles} value={role()} onChange={...} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <Select
                label={p.label}
                size={p.size}
                error={p.error || undefined}
                disabled={p.disabled}
                data={ROLE_OPTIONS}
                value={role()}
                onChange={(e) => setRole(e.currentTarget.value)}
              />
              <output>Selected: {role()}</output>
            </div>
          )}
        />
      );
    },
  },

  Autocomplete: {
    preview: () => (
      <div class="demo-mini-stack">
        <Autocomplete label="Framework" data={FRAMEWORK_LIST} placeholder="Type to search…" size="sm" />
      </div>
    ),
    playground: () => {
      const [val, setVal] = signal('');
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Favorite tool' },
            { name: 'placeholder', type: 'text', default: 'Type "Mi" or "Vi"…' },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`, `placeholder="${p.placeholder}"`];
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.disabled) attrs.push('disabled');
            return `<Autocomplete ${attrs.join(' ')} data={tools} value={val()} onChange={setVal} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <Autocomplete
                label={p.label}
                placeholder={p.placeholder}
                size={p.size}
                disabled={p.disabled}
                data={FRAMEWORK_LIST}
                value={val()}
                onChange={setVal}
              />
              <output>Value: {val() || '—'}</output>
            </div>
          )}
        />
      );
    },
  },

  MultiSelect: {
    preview: () => (
      <div class="demo-mini-stack">
        <MultiSelect label="Stack" data={FRAMEWORK_LIST} defaultValue={['Mikata', 'Vite']} size="sm" />
      </div>
    ),
    playground: () => {
      const [picked, setPicked] = signal<string[]>(['Mikata', 'TypeScript']);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Tech stack' },
            { name: 'searchable', type: 'boolean', default: true },
            { name: 'clearable', type: 'boolean', default: true },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`];
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.searchable) attrs.push('searchable');
            if (p.clearable) attrs.push('clearable');
            if (p.disabled) attrs.push('disabled');
            return `<MultiSelect ${attrs.join(' ')} data={tools} value={picked()} onChange={setPicked} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <MultiSelect
                label={p.label}
                size={p.size}
                searchable={p.searchable}
                clearable={p.clearable}
                disabled={p.disabled}
                data={FRAMEWORK_LIST}
                value={picked()}
                onChange={setPicked}
              />
              <output>Selected: {picked().join(', ') || 'none'}</output>
            </div>
          )}
        />
      );
    },
  },

  TagsInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <TagsInput label="Tags" defaultValue={['v1.0', 'ui']} placeholder="Add tag…" size="sm" />
      </div>
    ),
    playground: () => {
      const [tags, setTags] = signal<string[]>(['v1.0', 'stable', 'ui']);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Release tags' },
            { name: 'maxTags', type: 'number', default: 5, min: 1, max: 10 },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`, `maxTags={${p.maxTags}}`];
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.disabled) attrs.push('disabled');
            return `<TagsInput ${attrs.join(' ')} value={tags()} onChange={setTags} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <TagsInput
                label={p.label}
                size={p.size}
                maxTags={p.maxTags}
                disabled={p.disabled}
                placeholder="Type and press Enter"
                value={tags()}
                onChange={setTags}
              />
              <output>{tags().length} tags: {tags().join(', ') || 'none'}</output>
            </div>
          )}
        />
      );
    },
  },

  Slider: {
    preview: () => (
      <div class="demo-mini-stack">
        <Slider defaultValue={65} size="sm" />
      </div>
    ),
    playground: () => {
      const [val, setVal] = signal(65);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            COLOR_CTRL,
            { name: 'step', type: 'number', default: 5, min: 1, max: 25 },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`value={${val()}}`];
            if (p.step !== 1) attrs.push(`step={${p.step}}`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
            if (p.disabled) attrs.push('disabled');
            return `<Slider ${attrs.join(' ')} onValueChange={setValue} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <Slider
                value={val()}
                onValueChange={setVal}
                size={p.size}
                color={p.color}
                step={p.step}
                disabled={p.disabled}
                label={(n) => `${n}%`}
              />
              <output>Value: {val()}%</output>
            </div>
          )}
        />
      );
    },
  },

  RangeSlider: {
    preview: () => (
      <div class="demo-mini-stack">
        <RangeSlider defaultValue={[25, 75]} size="sm" />
      </div>
    ),
    playground: () => {
      const [range, setRange] = signal<[number, number]>([25, 75]);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            COLOR_CTRL,
            { name: 'step', type: 'number', default: 5, min: 1, max: 20 },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`value={[${range()[0]}, ${range()[1]}]}`];
            if (p.step !== 1) attrs.push(`step={${p.step}}`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
            if (p.disabled) attrs.push('disabled');
            return `<RangeSlider ${attrs.join(' ')} onValueChange={setRange} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <RangeSlider
                value={range()}
                onValueChange={setRange}
                size={p.size}
                color={p.color}
                step={p.step}
                disabled={p.disabled}
              />
              <output>Range: {range()[0]} – {range()[1]}</output>
            </div>
          )}
        />
      );
    },
  },

  Rating: {
    preview: () => <Rating defaultValue={4} size="md" />,
    playground: () => {
      const [stars, setStars] = signal(4);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'count', type: 'number', default: 5, min: 3, max: 10 },
            { name: 'readOnly', type: 'boolean', default: false },
          ]}
          code={(p) => {
            const attrs = [`value={${stars()}}`];
            if (p.count !== 5) attrs.push(`count={${p.count}}`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.readOnly) attrs.push('readOnly');
            return `<Rating ${attrs.join(' ')} onChange={setRating} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <Rating
                value={stars()}
                onChange={setStars}
                count={p.count}
                size={p.size}
                readOnly={p.readOnly}
              />
              <output>{stars()} / {p.count} stars</output>
            </div>
          )}
        />
      );
    },
  },

  Chip: {
    preview: () => (
      <Group gap="xs">
        <Chip defaultChecked size="sm">React-free</Chip>
        <Chip size="sm">Signals</Chip>
      </Group>
    ),
    playground: () => (
      <Playground
        controls={[
          SIZE_CTRL,
          COLOR_CTRL,
          { name: 'variant', type: 'select', options: ['filled', 'light', 'outline'], default: 'filled' },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs: string[] = [];
          if (p.variant !== 'filled') attrs.push(`variant="${p.variant}"`);
          if (p.size !== 'md') attrs.push(`size="${p.size}"`);
          if (p.color !== 'primary') attrs.push(`color="${p.color}"`);
          if (p.disabled) attrs.push('disabled');
          return `<Chip defaultChecked${attrs.length ? ' ' + attrs.join(' ') : ''}>Featured</Chip>`;
        }}
        render={(p) => (
          <Chip
            defaultChecked
            variant={p.variant}
            size={p.size}
            color={p.color}
            disabled={p.disabled}
          >
            Featured
          </Chip>
        )}
      />
    ),
    examples: [
      {
        title: 'ChipGroup (multi-select filter)',
        description: 'Pair `Chip` inside `ChipGroup` for compact multi-value filter bars.',
        render: () => {
          const [filters, setFilters] = signal<string | string[]>(['ui', 'kit']);
          return (
            <div class="demo-fields">
              <ChipGroup multiple value={filters()} onChange={setFilters}>
                <Chip value="core">Core</Chip>
                <Chip value="kit">Kit</Chip>
                <Chip value="ui">UI</Chip>
                <Chip value="router">Router</Chip>
              </ChipGroup>
              <output>Active: {(() => { const f = filters(); return Array.isArray(f) ? f.join(', ') : f; })()}</output>
            </div>
          );
        },
        code: `<ChipGroup multiple value={filters()} onChange={setFilters}>
  <Chip value="core">Core</Chip>
  <Chip value="kit">Kit</Chip>
  <Chip value="ui">UI</Chip>
</ChipGroup>`,
      },
    ],
  },

  Fieldset: {
    preview: () => (
      <div class="demo-mini-stack">
        <Fieldset legend="Account">
          <TextInput placeholder="ada@mikata.dev" size="xs" />
        </Fieldset>
      </div>
    ),
    playground: () => (
      <Playground
        controls={[
          { name: 'legend', type: 'text', default: 'Personal information' },
          { name: 'variant', type: 'select', options: ['default', 'filled', 'unstyled'], default: 'default' },
          DISABLED_CTRL,
        ]}
        code={(p) => {
          const attrs = [`legend="${p.legend}"`];
          if (p.variant !== 'default') attrs.push(`variant="${p.variant}"`);
          if (p.disabled) attrs.push('disabled');
          return `<Fieldset ${attrs.join(' ')}>…</Fieldset>`;
        }}
        render={(p) => (
          <div class="demo-fields">
            <Fieldset legend={p.legend} variant={p.variant} disabled={p.disabled}>
              <Stack gap="sm">
                <TextInput label="Name" placeholder="Ada Lovelace" size="sm" />
                <TextInput label="Email" placeholder="ada@mikata.dev" size="sm" />
              </Stack>
            </Fieldset>
          </div>
        )}
      />
    ),
  },

  FileInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <FileInput label="Avatar" placeholder="Choose image…" size="sm" />
      </div>
    ),
    playground: () => {
      const [file, setFile] = signal<File | File[] | null>(null);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Upload avatar' },
            { name: 'placeholder', type: 'text', default: 'Pick PNG or JPEG' },
            { name: 'clearable', type: 'boolean', default: true },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`, `placeholder="${p.placeholder}"`];
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.clearable) attrs.push('clearable');
            if (p.disabled) attrs.push('disabled');
            return `<FileInput ${attrs.join(' ')} onChange={setFile} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <FileInput
                label={p.label}
                placeholder={p.placeholder}
                size={p.size}
                clearable={p.clearable}
                disabled={p.disabled}
                value={file()}
                onChange={setFile}
              />
            </div>
          )}
        />
      );
    },
  },

  FileButton: {
    preview: () => (
      <FileButton onChange={() => {}}>
        {(open) => <Button size="sm" variant="outline" onClick={open}>Upload file</Button>}
      </FileButton>
    ),
    playground: () => {
      const [name, setName] = signal('No file chosen');
      return (
        <Playground
          controls={[
            { name: 'accept', type: 'text', default: 'image/png,image/jpeg' },
            { name: 'multiple', type: 'boolean', default: false },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`accept="${p.accept}"`];
            if (p.multiple) attrs.push('multiple');
            if (p.disabled) attrs.push('disabled');
            return `<FileButton ${attrs.join(' ')} onChange={setFiles}>{(open) => <Button onClick={open}>Upload</Button>}</FileButton>`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <FileButton
                accept={p.accept}
                multiple={p.multiple}
                disabled={p.disabled}
                onChange={(files) => {
                  if (!files) setName('No file chosen');
                  else if (Array.isArray(files)) setName(files.map((f) => f.name).join(', '));
                  else setName(files.name);
                }}
              >
                {(open) => <Button variant="outline" onClick={open} disabled={p.disabled}>Choose file</Button>}
              </FileButton>
              <output>{name()}</output>
            </div>
          )}
        />
      );
    },
  },

  Dropzone: {
    preview: () => (
      <div class="demo-mini-stack">
        <Dropzone title="Drop files here" description="PNG, SVG up to 5MB" onDrop={() => {}} />
      </div>
    ),
    playground: () => {
      const [dropped, setDropped] = signal('Drop or click to browse');
      return (
        <Playground
          controls={[
            { name: 'title', type: 'text', default: 'Drag assets here or click to select' },
            { name: 'description', type: 'text', default: 'PNG, JPEG, or WebP up to 5 MB' },
            { name: 'loading', type: 'boolean', default: false },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`title="${p.title}"`, `description="${p.description}"`];
            if (p.loading) attrs.push('loading');
            if (p.disabled) attrs.push('disabled');
            return `<Dropzone ${attrs.join(' ')} onDrop={handleDrop} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <Dropzone
                title={p.title}
                description={p.description}
                loading={p.loading}
                disabled={p.disabled}
                onDrop={(files) => setDropped(`Accepted: ${files.map((f) => f.name).join(', ')}`)}
              />
              <output>{dropped()}</output>
            </div>
          )}
        />
      );
    },
  },

  // Dates
  Calendar: {
    preview: () => <Calendar defaultDate={SAMPLE_DATE} defaultValue={SAMPLE_DATE} size="xs" />,
    playground: () => {
      const [picked, setPicked] = signal<string>(SAMPLE_DATE.toDateString());
      return (
        <Playground
          controls={[
            { name: 'size', type: 'select', options: ['xs', 'sm', 'md'], default: 'sm' },
            { name: 'type', type: 'select', options: ['default', 'range', 'multiple'], default: 'default' },
            { name: 'hideWeekdays', type: 'boolean', default: false },
          ]}
          code={(p) => {
            const attrs: string[] = [];
            if (p.type !== 'default') attrs.push(`type="${p.type}"`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.hideWeekdays) attrs.push('hideWeekdays');
            return `<Calendar ${attrs.join(' ')} onChange={setValue} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <Calendar
                defaultDate={SAMPLE_DATE}
                size={p.size}
                type={p.type}
                hideWeekdays={p.hideWeekdays}
                onChange={(v) => {
                  if (v instanceof Date) setPicked(v.toDateString());
                  else if (Array.isArray(v)) setPicked(v.map((d) => d ? d.toLocaleDateString('en-US') : '…').join(' → '));
                }}
              />
              <output>{picked()}</output>
            </div>
          )}
        />
      );
    },
  },

  MonthPicker: {
    preview: () => <MonthPicker defaultDate={SAMPLE_DATE} defaultValue={SAMPLE_DATE} size="xs" />,
    playground: () => {
      const [month, setMonth] = signal<Date | null>(SAMPLE_DATE);
      return (
        <Playground
          controls={[{ name: 'size', type: 'select', options: ['xs', 'sm', 'md'], default: 'sm' }]}
          code={(p) => `<MonthPicker${p.size !== 'md' ? ` size="${p.size}"` : ''} value={month()} onChange={setMonth} />`}
          render={(p) => (
            <div class="demo-fields">
              <MonthPicker size={p.size} value={month()} defaultDate={SAMPLE_DATE} onChange={setMonth} />
              <output>{month()?.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) ?? 'None'}</output>
            </div>
          )}
        />
      );
    },
  },

  YearPicker: {
    preview: () => <YearPicker defaultDate={SAMPLE_DATE} defaultValue={SAMPLE_DATE} size="xs" />,
    playground: () => {
      const [yr, setYr] = signal<Date | null>(SAMPLE_DATE);
      return (
        <Playground
          controls={[{ name: 'size', type: 'select', options: ['xs', 'sm', 'md'], default: 'sm' }]}
          code={(p) => `<YearPicker${p.size !== 'md' ? ` size="${p.size}"` : ''} value={year()} onChange={setYear} />`}
          render={(p) => (
            <div class="demo-fields">
              <YearPicker size={p.size} value={yr()} defaultDate={SAMPLE_DATE} onChange={setYr} />
              <output>{yr()?.getFullYear() ?? 'None'}</output>
            </div>
          )}
        />
      );
    },
  },

  DatePicker: {
    preview: () => <DatePicker defaultDate={SAMPLE_DATE} defaultValue={SAMPLE_DATE} size="xs" />,
    playground: () => {
      const [picked, setPicked] = signal<string>(SAMPLE_DATE.toDateString());
      return (
        <Playground
          controls={[
            { name: 'size', type: 'select', options: ['xs', 'sm', 'md'], default: 'sm' },
            { name: 'type', type: 'select', options: ['default', 'range', 'multiple'], default: 'default' },
            { name: 'defaultLevel', type: 'select', options: ['day', 'month', 'year'], default: 'day' },
          ]}
          code={(p) => {
            const attrs: string[] = [];
            if (p.type !== 'default') attrs.push(`type="${p.type}"`);
            if (p.defaultLevel !== 'day') attrs.push(`defaultLevel="${p.defaultLevel}"`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            return `<DatePicker ${attrs.join(' ')} onChange={setValue} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <DatePicker
                defaultDate={SAMPLE_DATE}
                size={p.size}
                type={p.type}
                defaultLevel={p.defaultLevel}
                onChange={(v) => {
                  if (v instanceof Date) setPicked(v.toDateString());
                  else if (Array.isArray(v)) setPicked(v.map((d) => d ? d.toLocaleDateString('en-US') : '…').join(' → '));
                }}
              />
              <output>{picked()}</output>
            </div>
          )}
        />
      );
    },
  },

  DateInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <DateInput label="Start date" placeholder="YYYY-MM-DD" locale="en-US" size="sm" />
      </div>
    ),
    playground: () => {
      const [date, setDate] = signal<Date | null>(null);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Start date' },
            { name: 'clearable', type: 'boolean', default: true },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`, 'locale="en-US"'];
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.clearable) attrs.push('clearable');
            if (p.disabled) attrs.push('disabled');
            return `<DateInput ${attrs.join(' ')} onChange={setDate} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <DateInput
                label={p.label}
                locale="en-US"
                placeholder="YYYY-MM-DD"
                size={p.size}
                clearable={p.clearable}
                disabled={p.disabled}
                onChange={setDate}
              />
              <output>{date()?.toLocaleDateString('en-US', { dateStyle: 'long' }) ?? 'No date selected'}</output>
            </div>
          )}
        />
      );
    },
  },

  DatePickerInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <DatePickerInput label="Launch date" defaultValue={SAMPLE_DATE} locale="en-US" size="sm" />
      </div>
    ),
    playground: () => {
      const [val, setVal] = signal<Date | Date[] | [Date | null, Date | null] | null>(SAMPLE_DATE);
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'type', type: 'select', options: ['default', 'range', 'multiple'], default: 'default' },
            { name: 'label', type: 'text', default: 'Launch date' },
            { name: 'clearable', type: 'boolean', default: true },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`];
            if (p.type !== 'default') attrs.push(`type="${p.type}"`);
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.clearable) attrs.push('clearable');
            if (p.disabled) attrs.push('disabled');
            return `<DatePickerInput ${attrs.join(' ')} onChange={setValue} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <DatePickerInput
                label={p.label}
                type={p.type}
                size={p.size}
                clearable={p.clearable}
                disabled={p.disabled}
                value={val()}
                onChange={setVal}
                locale="en-US"
              />
            </div>
          )}
        />
      );
    },
    examples: [
      {
        title: 'MonthPickerInput & YearPickerInput',
        description: 'Companion popover inputs for picking a month or year directly.',
        render: () => (
          <Stack gap="sm">
            <MonthPickerInput label="Billing month" defaultValue={SAMPLE_DATE} locale="en-US" />
            <YearPickerInput label="Fiscal year" defaultValue={SAMPLE_DATE} locale="en-US" />
          </Stack>
        ),
        code: `<MonthPickerInput label="Billing month" locale="en-US" />
<YearPickerInput label="Fiscal year" locale="en-US" />`,
      },
    ],
  },

  TimeInput: {
    preview: () => (
      <div class="demo-mini-stack">
        <TimeInput label="Standup" defaultValue="09:30" size="sm" />
      </div>
    ),
    playground: () => {
      const [time, setTime] = signal('09:30');
      return (
        <Playground
          controls={[
            SIZE_CTRL,
            { name: 'label', type: 'text', default: 'Reminder time' },
            { name: 'withSeconds', type: 'boolean', default: false },
            DISABLED_CTRL,
          ]}
          code={(p) => {
            const attrs = [`label="${p.label}"`];
            if (p.withSeconds) attrs.push('withSeconds');
            if (p.size !== 'md') attrs.push(`size="${p.size}"`);
            if (p.disabled) attrs.push('disabled');
            return `<TimeInput ${attrs.join(' ')} value={time()} onChange={setTime} />`;
          }}
          render={(p) => (
            <div class="demo-fields">
              <TimeInput
                label={p.label}
                size={p.size}
                withSeconds={p.withSeconds}
                disabled={p.disabled}
                value={time()}
                onChange={setTime}
              />
              <output>Selected: {time() || '—'}</output>
            </div>
          )}
        />
      );
    },
  },
};
