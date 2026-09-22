import { defineConfig } from 'tsup';
import { devFlagPlugin } from '../../scripts/tsup-dev';

export default defineConfig({
  entry: ['src/index.ts', 'src/jsx-runtime.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  treeshake: true,
  esbuildPlugins: [devFlagPlugin],
});
