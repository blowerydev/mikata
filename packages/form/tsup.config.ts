import { devFlagConfig } from '../../scripts/tsup-dev';

export default devFlagConfig({
  entry: [
    'src/index.ts',
    'src/resolvers/zod.ts',
    'src/resolvers/yup.ts',
    'src/resolvers/valibot.ts',
    'src/resolvers/superstruct.ts',
    'src/resolvers/joi.ts',
  ],
});
