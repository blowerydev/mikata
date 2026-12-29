<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms` — do not edit directly. -->

# @mikata/form

Form state, field props, validation resolvers, nested path helpers, and field-array utilities.

## Install

```bash
pnpm add @mikata/form
```

## When to use

- Forms that need touched/dirty/error state.
- Validation with custom functions or schema-library resolvers.
- Repeatable field groups such as addresses, contacts, and line items.

## Exports

- `createForm, createFieldArray`
- `getPath, setPath`
- `FormOptions, MikataForm, ValidatorSpec`

## Core APIs

| API | Kind | Use |
| --- | --- | --- |
| `createForm(options)` | Form | Creates fine-grained field values, typed dot-paths, errors, isSubmitting, input props, async validation, submit, and reset helpers. |
| `form.getInputProps(path, options?)` | Fields | Connects DOM/UI inputs to fine-grained form state. |
| `form.onSubmit(onValid, onInvalid?), form.validateAsync()` | Submit | Validates (including async validators), tracks isSubmitting, and dispatches submit callbacks. |
| `createFieldArray(form, path)` | Arrays | Manages repeatable nested fields. |
| `zodResolver, valibotResolver, yupResolver, joiResolver, superstructResolver` | Resolvers | Validate with a schema library. Each is imported from @mikata/form/resolvers/<library>. |
| `getPath, setPath` | Utilities | Read and write nested values by dotted path. |

## Example

```tsx
import { createForm } from '@mikata/form';

const form = createForm({
  initialValues: { email: '', password: '' },
  validate: {
    email: (value) => String(value).includes('@') ? null : 'Enter an email',
    password: (value) => String(value).length >= 8 ? null : 'Use at least 8 characters',
  },
});

export function LoginForm() {
  return (
    <form onSubmit={form.onSubmit((values) => console.log(values))}>
      <input {...form.getInputProps('email')} />
      <input type="password" {...form.getInputProps('password')} />
      <button type="submit">Sign in</button>
    </form>
  );
}
```

## Documentation

- [Forms guide](https://blowerydev.github.io/mikata/state/forms)
- [Model binding](https://blowerydev.github.io/mikata/core/model-binding)
- [Inputs](https://blowerydev.github.io/mikata/ui/inputs)
- [Package reference](https://blowerydev.github.io/mikata/packages/form)
- [LLM documentation index (llms.txt)](https://blowerydev.github.io/mikata/llms.txt)
