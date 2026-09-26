import { createIcon, Close } from '../../internal/icons';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { useUILabels } from '../../utils/use-i18n-optional';
import { ActionIcon } from '../ActionIcon';
import type { CloseButtonProps } from './CloseButton.types';
import './CloseButton.css';

export function CloseButton(userProps: CloseButtonProps = {}): HTMLButtonElement {
  const props = useProps<CloseButtonProps>('CloseButton', userProps);

  const labels = useUILabels();
  const svg = createIcon(Close, { strokeWidth: 1.5 });

  return ActionIcon({
    variant: 'subtle',
    color: 'gray',
    get size() { return props.size ?? 'md'; },
    get disabled() { return props.disabled; },
    get onClick() { return props.onClick; },
    get ['aria-label']() { return props['aria-label'] ?? labels.close; },
    get class() { return mergeClasses('mkt-close-button', props.class); },
    ref: props.ref,
    children: svg,
  });
}
