import { createIcon, CheckCircle, Info, Warning } from '@mikata/icons';

export type CalloutVariant = 'note' | 'tip' | 'warning';

export interface CalloutProps {
  variant?: CalloutVariant;
  title?: string;
  children?: unknown;
}

const DEFAULT_TITLES: Record<CalloutVariant, string> = {
  note: 'Note',
  tip: 'Tip',
  warning: 'Warning',
};

const ICONS = {
  note: Info,
  tip: CheckCircle,
  warning: Warning,
} as const;

export function Callout(props: CalloutProps) {
  const variant: CalloutVariant = props.variant ?? 'note';
  const title = props.title ?? DEFAULT_TITLES[variant];
  const icon = ICONS[variant];

  return (
    <aside class={`callout callout-${variant}`} aria-label={title}>
      <div class="callout-title">
        {createIcon(icon, { size: 16, class: 'callout-icon' })}
        <span>{title}</span>
      </div>
      <div class="callout-body">{props.children}</div>
    </aside>
  );
}
