import tseslint from 'typescript-eslint';
import mikata from './packages/eslint-plugin/dist/index.js';

const tsLanguageOptions = {
  parser: tseslint.parser,
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
};

// @mikata/ui files that still register listeners/timers without an
// `onCleanup` the rule can see. They lint at `warn` until fixed; every
// other ui file (including new ones) lints at `error`. Remove entries as
// they're cleaned up.
const UI_CLEANUP_BACKLOG = [
  'packages/ui/src/components/Accordion/Accordion.tsx',
  'packages/ui/src/components/ActionIcon/ActionIcon.tsx',
  'packages/ui/src/components/Alert/Alert.tsx',
  'packages/ui/src/components/Autocomplete/Autocomplete.tsx',
  'packages/ui/src/components/Avatar/Avatar.tsx',
  'packages/ui/src/components/Burger/Burger.tsx',
  'packages/ui/src/components/Button/Button.tsx',
  'packages/ui/src/components/Chip/Chip.tsx',
  'packages/ui/src/components/ColorSwatch/ColorSwatch.tsx',
  'packages/ui/src/components/DateInput/DateInput.tsx',
  'packages/ui/src/components/DatePickerInput/DatePickerInput.tsx',
  'packages/ui/src/components/FileButton/FileButton.tsx',
  'packages/ui/src/components/FileInput/FileInput.tsx',
  'packages/ui/src/components/Image/Image.tsx',
  'packages/ui/src/components/Input/Input.tsx',
  'packages/ui/src/components/MultiSelect/MultiSelect.tsx',
  'packages/ui/src/components/NavLink/NavLink.tsx',
  'packages/ui/src/components/Notification/Notification.tsx',
  'packages/ui/src/components/NumberInput/NumberInput.tsx',
  'packages/ui/src/components/Overlay/Overlay.tsx',
  'packages/ui/src/components/PasswordInput/PasswordInput.tsx',
  'packages/ui/src/components/PinInput/PinInput.tsx',
  'packages/ui/src/components/Radio/Radio.tsx',
  'packages/ui/src/components/Rating/Rating.tsx',
  'packages/ui/src/components/ScrollArea/ScrollArea.tsx',
  'packages/ui/src/components/Slider/Slider.tsx',
  'packages/ui/src/components/Stepper/Stepper.tsx',
  'packages/ui/src/components/Switch/Switch.tsx',
  'packages/ui/src/components/Tabs/Tabs.tsx',
  'packages/ui/src/components/TagsInput/TagsInput.tsx',
  'packages/ui/src/components/Textarea/Textarea.tsx',
  'packages/ui/src/components/TimeInput/TimeInput.tsx',
  'packages/ui/src/components/UnstyledButton/UnstyledButton.tsx',
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.pnpm-store/**',
      'llms.txt',
    ],
  },
  {
    // App code gets the full kit-aware preset users get.
    files: [
      'apps/*/src/**/*.{ts,tsx}',
      'examples/*/src/**/*.{ts,tsx}',
      'playground/src/**/*.{ts,tsx}',
    ],
    languageOptions: tsLanguageOptions,
    ...mikata.configs['recommended-kit'],
  },
  {
    // Library code: `rules-of-setup` and friends assume app components,
    // so @mikata/ui takes only the subscription-cleanup rule.
    files: ['packages/ui/src/**/*.{ts,tsx}'],
    languageOptions: tsLanguageOptions,
    plugins: {
      '@mikata': mikata,
    },
    rules: {
      '@mikata/require-effect-cleanup': 'error',
    },
  },
  {
    // Scripts that build and check the docs. They run in Node, not in an app.
    files: ['apps/docs/*.ts'],
    extends: [...tseslint.configs.recommended],
    // This version of the rule does not load with ESLint 9.
    rules: { '@typescript-eslint/no-unused-expressions': 'off' },
  },
  {
    files: UI_CLEANUP_BACKLOG,
    rules: {
      '@mikata/require-effect-cleanup': 'warn',
    },
  },
);
