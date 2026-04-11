import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      'hyper4-core': path.resolve(__dirname, '../src/core'),
      'hyper4-ai': path.resolve(__dirname, '../src/ai'),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
