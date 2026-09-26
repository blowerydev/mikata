/**
 * Next highlighted option index for an Arrow key in a combobox listbox.
 * Wraps at both ends; with nothing highlighted (`-1`), ArrowDown lands
 * on the first option and ArrowUp on the last. Returns `-1` when the
 * list is empty.
 */
export function stepActiveIndex(current: number, delta: 1 | -1, count: number): number {
  if (count <= 0) return -1;
  if (current < 0) return delta > 0 ? 0 : count - 1;
  return (current + delta + count) % count;
}
