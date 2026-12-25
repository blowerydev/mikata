import { createI18n } from 'mikata';

const en = {
  greeting: 'Hello {{name}}',
  intro: 'Welcome to your new Mikata app.',
  items: '{count, plural, =0 {No items} one {# item} other {# items}}',
};

const fr = {
  greeting: 'Bonjour {{name}}',
  intro: 'Bienvenue dans votre nouvelle app Mikata.',
  items: '{count, plural, =0 {Aucun article} one {# article} other {# articles}}',
};

/** Typed keys for `useI18n<Messages>()`. */
export type Messages = typeof en;

const options = {
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, fr },
};

/* @if:!kit */
export const i18n = createI18n(options);
/* @endif */
/* @if:kit */
// The server renders many requests from one module, so each render gets its
// own instance. Changing the locale then affects only that visitor.
export const createAppI18n = () => createI18n(options);
/* @endif */
