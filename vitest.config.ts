import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      './test',
      './**/*.{test,spec,itest}.ts(x)?',
    ],
    fileParallelism: false,
  },
})