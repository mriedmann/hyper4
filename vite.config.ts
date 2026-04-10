import { defineConfig } from 'vite';

export default defineConfig({
  base: '/hyper4/',
  root: '.',
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
