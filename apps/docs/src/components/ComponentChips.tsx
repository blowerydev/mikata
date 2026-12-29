import { Link } from '@mikata/router';

export interface ComponentChipsProps {
  /** Component or helper names to display as inline chips. */
  names: readonly string[];
  /** Optional explicit route targets for non-component helpers (e.g. `toast`). */
  links?: Record<string, string>;
}

/**
 * Renders component chips in UI category Sub-group cards.
 * Uppercase component names link directly to their generated entry on
 * `/ui/components#<Name>`; lowercase utilities link only when explicitly mapped.
 */
export function ComponentChips(props: ComponentChipsProps) {
  return (
    <div class="component-list">
      {props.names.map((name) => {
        const href = props.links?.[name] ?? (/^[A-Z]/.test(name) ? `/ui/components#${name}` : undefined);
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
