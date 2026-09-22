/**
 * Brand shared by every readable reactive getter (signal and computed).
 *
 * Registered with `Symbol.for` so `isSignal()` keeps working when an app
 * ends up with more than one copy of this package.
 */
export const SIGNAL_BRAND: unique symbol = Symbol.for('mikata:signal');
