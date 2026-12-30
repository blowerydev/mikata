import { afterAll, bench, describe } from 'vitest';
import { createScope, effect, flushSync, renderEffect } from '@mikata/reactivity';
import { createForm, getPath, setPath } from '@mikata/form';

let sink = 0;

const nestedValues = {
  user: {
    profile: {
      name: 'Ada',
      address: {
        city: 'London',
        postalCode: 'N1',
      },
    },
  },
  rows: Array.from({ length: 500 }, (_, id) => ({
    id,
    name: `Row ${id}`,
    meta: { active: id % 2 === 0 },
  })),
};

function makeForm() {
  return createForm({
    initialValues: nestedValues,
    validate: {
      user: {
        profile: {
          name: (value) => String(value ?? '').length > 0 ? null : 'Required',
          address: {
            city: (value) => String(value ?? '').length > 0 ? null : 'Required',
          },
        },
      },
      rows: (value) => Array.isArray(value) && value.length > 0 ? null : 'Rows required',
    },
  });
}

describe('@mikata/form', () => {
  bench('get nested paths 100k times', () => {
    let total = 0;
    for (let i = 0; i < 100_000; i++) {
      total += String(getPath(nestedValues, 'user.profile.address.city')).length;
      total += Number(getPath(nestedValues, `rows.${i % 500}.id`));
    }
    sink = total;
  });

  bench('set nested path 10k times', () => {
    let value = nestedValues;
    for (let i = 0; i < 10_000; i++) {
      value = setPath(value, `rows.${i % 500}.meta.active`, i % 2 === 0) as typeof nestedValues;
    }
    sink = Number(getPath(value, 'rows.0.id'));
  });

  bench('validate form with nested validator spec 1k times', () => {
    const form = makeForm();
    let errors = 0;
    for (let i = 0; i < 1_000; i++) {
      const result = form.validate();
      if (result.hasErrors) errors++;
    }
    sink = errors;
  });

  bench('field array move and entries across 500 rows', () => {
    const form = makeForm();
    const rows = form.fieldArray('rows');
    for (let i = 0; i < 250; i++) {
      rows.move(i, 499 - i);
      sink += rows.entries().length;
    }
  });

  // Realistic 100-field bound form with per-field value + error bindings and dirty indicator
  const boundInitial: Record<string, string> = {};
  for (let i = 0; i < 100; i++) boundInitial[`f${i}`] = `initial-${i}`;
  const boundForm = createForm({
    initialValues: boundInitial,
    clearInputErrorOnChange: true,
  });
  let boundUpdates = 0;
  const boundScope = createScope(() => {
    for (let i = 0; i < 100; i++) {
      const props = boundForm.getInputProps(`f${i}`, { withFocus: false });
      renderEffect(() => {
        boundUpdates += String(props.value ?? '').length;
      });
      renderEffect(() => {
        boundUpdates += props.error?.() ? 1 : 0;
      });
    }
    effect(() => {
      boundUpdates += boundForm.isDirty() ? 1 : 0;
    });
  });
  flushSync();

  bench('type into 1 field on 100-field bound form 500 times', () => {
    for (let i = 0; i < 500; i++) {
      if (i % 10 === 0) boundForm.setFieldError('f0', 'Invalid');
      boundForm.setFieldValue('f0', `typed-${i}`);
    }
    flushSync();
    sink = boundUpdates;
  });

  bench('consecutive setFieldValue across 10 fields 100 times', () => {
    for (let i = 0; i < 100; i++) {
      for (let f = 0; f < 10; f++) {
        boundForm.setFieldValue(`f${f}`, `batch-${i}-${f}`);
      }
    }
    flushSync();
    sink = boundUpdates;
  });

  afterAll(() => {
    boundScope.dispose();
  });
});

void sink;
