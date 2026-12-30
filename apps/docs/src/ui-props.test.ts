import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as ui from '@mikata/ui';
import { readComponentDocs } from '../ui-props';
import { COMPONENT_DEMOS } from './demos';
import { COMPONENT_META, PAIRED_COMPONENTS, UI_CATEGORIES } from './ui-catalog';

const root = join(import.meta.dirname, '../../..');
const groups = readComponentDocs(join(root, 'packages/ui/src'));
const components = groups.flatMap(group => group.components);

describe('UI component reference', () => {
  it('covers every component the package exports', () => {
    const exported = Object.keys(ui).filter(name => /^[A-Z][a-z]/.test(name) && name !== 'ThemeProvider');
    expect(components.map(component => component.name).sort()).toEqual(exported.sort());
  });

  it('reads types, descriptions, slots, and inherited props', () => {
    const find = (component: string, prop: string) => components
      .find(item => item.name === component)?.props.find(item => item.name === prop);
    expect(find('Button', 'variant')?.type).toBe("'filled' | 'outline' | 'light' | 'subtle' | 'transparent'");
    expect(find('Tabs', 'items')?.required).toBe(true);
    expect(find('TextInput', 'type')?.description).toContain('PasswordInput');
    expect(find('DatePickerInput', 'placeholder')).toBeDefined();

    const textInput = components.find(item => item.name === 'TextInput');
    expect(textInput?.parts).toContain('input');
    expect(textInput?.sourceDir).toBe('TextInput');
  });

  it('maps every group into UI_CATEGORIES and provides demos + metadata for every primary page', () => {
    const mappedGroups = UI_CATEGORIES.flatMap(cat => cat.sourceGroups);
    expect(mappedGroups.sort()).toEqual(groups.map(group => group.title).sort());

    const primary = components.filter(c => !PAIRED_COMPONENTS[c.name]);
    const missingMeta = primary.filter(c => !COMPONENT_META[c.name]?.summary).map(c => c.name);
    const missingDemo = primary.filter(c => !COMPONENT_DEMOS[c.name]).map(c => c.name);
    expect(missingMeta).toEqual([]);
    expect(missingDemo).toEqual([]);
  });
});
