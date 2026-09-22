import { defineConfig } from 'tsup';
import { devFlagPlugin } from '../../scripts/tsup-dev';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  treeshake: true,
  esbuildPlugins: [devFlagPlugin],
});
