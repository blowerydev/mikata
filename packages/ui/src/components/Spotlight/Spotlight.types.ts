import type { MikataBaseProps, ClassNamesInput } from '../../types';

export type SpotlightParts =
  | 'root'
  | 'overlay'
  | 'content'
  | 'search'
  | 'list'
  | 'group'
  | 'action'
  | 'empty'
  | 'footer';

export interface SpotlightAction {
  id: string;
  label: string;
  description?: string;
  group?: string;
  keywords?: string[];
  icon?: Node;
  shortcut?: string;
  disabled?: boolean;
  onTrigger: () => void;
}

export interface SpotlightController {
  opened: () => boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

export interface SpotlightProps extends MikataBaseProps {
  /** Action items to search and execute */
  actions: SpotlightAction[] | (() => SpotlightAction[]);
  /** Controlled open state (alternative to `controller`) */
  opened?: boolean;
  /** Called when spotlight requests closing */
  onClose?: () => void;
  /** Imperative controller created by `createSpotlight()` */
  controller?: SpotlightController;
  /** Global hotkey(s) to toggle spotlight (default: 'mod+k'). Set `false` to disable. */
  shortcut?: string | string[] | false;
  /** Search input placeholder */
  placeholder?: string;
  /** Message shown when no actions match */
  nothingFound?: string;
  /** Highlight matching query substring in labels (default: true) */
  highlightQuery?: boolean;
  /** Max visible height of the results list (default: '22rem') */
  maxHeight?: string;
  /** Max results rendered (default: 50) */
  limit?: number;
  /** Called whenever the search query changes */
  onQueryChange?: (query: string) => void;
  classNames?: ClassNamesInput<SpotlightParts>;
}
