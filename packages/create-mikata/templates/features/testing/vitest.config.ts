import { defineConfig } from 'vitest/config';
import mikata from '@mikata/compiler';
import { mikataKit } from '@mikata/kit'; // @line-if:kit

export default defineConfig({
  plugins: [
    mikata(),
    mikataKit(), // @line-if:kit
  ],
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
