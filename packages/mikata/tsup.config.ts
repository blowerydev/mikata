import { libraryConfig } from '../../scripts/tsup-dev';

export default libraryConfig({
  entry: ['src/index.ts', 'src/jsx-runtime.ts'],
});
