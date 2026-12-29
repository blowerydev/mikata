import type { MikataColor } from '../../types';

export type ToastPosition = 'top-right' | 'top-left' | 'top-center' | 'bottom-right' | 'bottom-left' | 'bottom-center';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  title?: string;
  message: string;
  color?: MikataColor;
  /** Auto-dismiss delay in ms (default 5000). 0 keeps the toast open. */
  duration?: number;
  closable?: boolean;
  /** Show a loading spinner icon */
  loading?: boolean;
  /** Pause auto-dismiss timer while hovered or focused (default: true) */
  pauseOnHover?: boolean;
  /** Optional inline action button (e.g. Undo) */
  action?: ToastAction;
  /** ARIA live role (defaults to 'alert' for red/error, 'status' otherwise) */
  role?: 'status' | 'alert';
  icon?: () => Node;
  position?: ToastPosition;
}

export type ToastUpdateOptions = Partial<ToastOptions>;

export interface ToastPromiseMessages<T> {
  loading: string | ToastOptions;
  success: string | ((value: T) => string | ToastOptions);
  error: string | ((err: unknown) => string | ToastOptions);
}

export interface ToastInstance {
  id: string;
  close: () => void;
  update: (options: ToastUpdateOptions) => void;
}

export interface ToastManager {
  show: (options: ToastOptions) => ToastInstance;
  update: (id: string, options: ToastUpdateOptions) => void;
  promise: <T>(promise: Promise<T>, messages: ToastPromiseMessages<T>, options?: Partial<ToastOptions>) => Promise<T>;
  success: (message: string, options?: Omit<ToastOptions, 'message' | 'color'>) => ToastInstance;
  error: (message: string, options?: Omit<ToastOptions, 'message' | 'color'>) => ToastInstance;
  warning: (message: string, options?: Omit<ToastOptions, 'message' | 'color'>) => ToastInstance;
  info: (message: string, options?: Omit<ToastOptions, 'message' | 'color'>) => ToastInstance;
  closeAll: () => void;
}
