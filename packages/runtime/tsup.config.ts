import { devFlagConfig } from '../../scripts/tsup-dev';

export default devFlagConfig({
  entry: ['src/index.ts', 'src/jsx-runtime.ts'],
});
