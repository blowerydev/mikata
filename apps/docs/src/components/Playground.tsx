import { signal } from '@mikata/reactivity';
import { reactiveProps, show } from '@mikata/runtime';
import {
  Checkbox,
  NumberInput,
  Select,
  TextInput,
} from '@mikata/ui';

export type PlaygroundControl =
  | { name: string; type: 'select'; options: readonly string[]; default: string; label?: string }
  | { name: string; type: 'color'; options: readonly string[]; default: string; label?: string }
  | { name: string; type: 'boolean'; default: boolean; label?: string }
  | { name: string; type: 'text'; default: string; label?: string }
  | {
      name: string;
      type: 'number';
      default: number;
      min?: number;
      max?: number;
      step?: number;
      label?: string;
    };

// Per-control value type. The `select` / `color` branches infer the element
// type of the `options` tuple so call sites keep literal unions.
type ControlValue<C> =
  C extends { type: 'select' | 'color'; options: readonly (infer O)[] } ? O :
  C extends { type: 'boolean' } ? boolean :
  C extends { type: 'number' } ? number :
  C extends { type: 'text' } ? string :
  never;

export type ControlsToProps<Cs extends readonly PlaygroundControl[]> = {
  [C in Cs[number] as C['name']]: ControlValue<C>;
};

export interface PlaygroundProps<Cs extends readonly PlaygroundControl[]> {
  controls: Cs;
  render: (props: ControlsToProps<Cs>) => Node;
  /** Optional live JSX snippet generator displayed with a Copy button below the preview */
  code?: (props: ControlsToProps<Cs>) => string;
}

export function Playground<const Cs extends readonly PlaygroundControl[]>(
  props: PlaygroundProps<Cs>,
) {
  const getters: Record<string, () => unknown> = {};
  const setters = new Map<string, (v: unknown) => void>();
  for (const control of props.controls) {
    const [get, setValue] = signal<unknown>(control.default);
    getters[control.name] = get;
    setters.set(control.name, setValue);
  }

  const liveProps = reactiveProps(getters) as ControlsToProps<Cs>;
  const [copied, setCopied] = signal(false);

  const set = (name: string, v: unknown): void => {
    setters.get(name)!(v);
  };

  const isDirty = (): boolean =>
    props.controls.some((control) => getters[control.name]!() !== control.default);

  const resetAll = (): void => {
    for (const control of props.controls) {
      setters.get(control.name)!(control.default);
    }
  };

  const copyCode = (): void => {
    if (!props.code) return;
    const text = props.code(liveProps);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div class="playground">
      <div class="playground-preview">{() => props.render(liveProps)}</div>
      <div class="playground-controls">
        {() =>
          props.controls.map((control) => (
            <ControlInput control={control} get={getters[control.name]!} set={set} />
          ))
        }
        <button type="button" class="playground-reset" disabled={!isDirty()} onClick={resetAll}>
          Reset defaults
        </button>
      </div>
      {show(() => !!props.code, () => (
        <div class="playground-code">
          <code>{() => props.code!(liveProps)}</code>
          <button type="button" class="playground-copy" onClick={copyCode}>
            {() => (copied() ? 'Copied' : 'Copy JSX')}
          </button>
        </div>
      ))}
    </div>
  );
}

function ControlInput(props: {
  control: PlaygroundControl;
  get: () => unknown;
  set: (name: string, v: unknown) => void;
}) {
  const c = props.control;
  const label = c.label ?? c.name;

  if (c.type === 'color') {
    return (
      <div class="playground-color-control">
        <span class="playground-color-label">{label}</span>
        <div class="playground-swatches" role="group" aria-label={label}>
          {c.options.map((color) => (
            <button
              type="button"
              class="playground-swatch"
              title={color}
              aria-label={color}
              aria-pressed={props.get() === color}
              style={{ background: `var(--mkt-color-${color}-filled, var(--mkt-color-${color}-6))` }}
              onClick={() => props.set(c.name, color)}
            />
          ))}
        </div>
      </div>
    );
  }

  if (c.type === 'select') {
    return Select({
      label,
      size: 'sm',
      data: c.options.map((opt) => ({ value: opt, label: opt })),
      get value() { return String(props.get()); },
      onChange: (e) => props.set(c.name, e.currentTarget.value),
    });
  }

  if (c.type === 'boolean') {
    return Checkbox({
      label,
      size: 'sm',
      get checked() { return Boolean(props.get()); },
      onChange: (e) =>
        props.set(c.name, (e.target as HTMLInputElement).checked),
    });
  }

  if (c.type === 'number') {
    return NumberInput({
      label,
      size: 'sm',
      get value() { return Number(props.get()); },
      min: c.min,
      max: c.max,
      step: c.step,
      onValueChange: (v) => props.set(c.name, v),
    });
  }

  return TextInput({
    label,
    size: 'sm',
    get value() { return String(props.get()); },
    onInput: (e) => props.set(c.name, e.currentTarget.value),
  });
}
