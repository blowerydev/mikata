import { libraryConfig } from '../../scripts/tsup-dev';

export default libraryConfig({
  external: ['vite', '@babel/core'],
});
