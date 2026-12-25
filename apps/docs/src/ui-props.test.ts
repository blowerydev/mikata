import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as ui from '@mikata/ui';
import { readComponentDocs } from '../ui-props';

const root = join(import.meta.dirname, '../../..');
const groups = readComponentDocs(join(root, 'packages/ui/src'));
const components = groups.flatMap(group => group.components);

describe('UI component reference', () => {
  it('covers every component the package exports', () => {
    const exported = Object.keys(ui).filter(name => /^[A-Z][a-z]/.test(name) && name !== 'ThemeProvider');
    expect(components.map(component => component.name).sort()).toEqual(exported.sort());
  });

  it('reads types, descriptions and inherited props', () => {
    const find = (component: string, prop: string) => components
      .find(item => item.name === component)?.props.find(item => item.name === prop);
    expect(find('Button', 'variant')?.type).toBe("'filled' | 'outline' | 'light' | 'subtle' | 'transparent'");
    expect(find('Tabs', 'items')?.required).toBe(true);
    expect(find('TextInput', 'type')?.description).toContain('PasswordInput');
    expect(find('DatePickerInput', 'placeholder')).toBeDefined();
  });

  it('shows every group on the reference page', () => {
    const page = readFileSync(join(import.meta.dirname, 'routes/ui/components.tsx'), 'utf8');
    const shown = [...page.matchAll(/group="([^"]+)"/g)].map(match => match[1]);
    expect(shown.sort()).toEqual(groups.map(group => group.title).sort());
  });
});
