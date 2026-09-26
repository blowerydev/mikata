import { libraryConfig } from '../../scripts/tsup-dev';

export default libraryConfig({
  entry: ['src/index.ts', 'src/styles.ts'],
  dts: { entry: 'src/index.ts' },
  esbuildOptions(options) {
    options.bundle = true;
  },
  // After the JS + CSS are written, flatten the theme tokens and
  // prepend them to dist/styles.css. Without this, component rules
  // that reference semantic vars (--mkt-color-primary-filled, ...)
  // have nothing to resolve against on first paint and the user sees
  // unstyled content until `installThemeVars()` runs post-hydration.
  onSuccess: 'node scripts/emit-tokens-css.mjs',
});
