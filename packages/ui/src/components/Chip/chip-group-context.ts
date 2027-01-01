import { createContext } from '@mikata/runtime';

/** Lets a `Chip` join the `ChipGroup` around it, also when it is added later. Returns how to leave. */
export const ChipGroupContext = createContext<((input: HTMLInputElement) => () => void) | null>(null);
