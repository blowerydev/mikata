import { Link } from '@mikata/router';
import { componentPath } from '../ui-catalog';

export interface ComponentChipsProps {
  /** Component or helper names to display as inline chips. */
  names: readonly string[];
  /** Optional explicit route targets for non-component helpers (e.g. `toast`). */
  links?: Record<string, string>;
}

/**
 * Renders component chips in UI category Sub-group cards.
 * Uppercase component names link directly to their dedicated page under
 * `/ui/components/<slug>`; lowercase utilities link only when explicitly mapped.
 */
export function ComponentChips(props: ComponentChipsProps) {
  return (
    <div class="component-list">
      {props.names.map((name) => {
        const href = props.links?.[name] ?? (/^[A-Z]/.test(name) ? componentPath(name) : undefined);
        return href ? (
          <Link to={href} class="component-chip-link">
            <code>{name}</code>
          </Link>
        ) : (
          <code>{name}</code>
        );
      })}
    </div>
  );
}
