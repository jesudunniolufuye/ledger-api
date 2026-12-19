import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.itest.ts'],
    fileParallelism: false,
  },
})