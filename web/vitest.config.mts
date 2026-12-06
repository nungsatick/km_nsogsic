import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: { environment: 'node', fileParallelism: false, globalSetup: ['./tests/global-setup.ts'], setupFiles: ['./vitest.setup.ts'], include: ['tests/**/*.spec.ts'], testTimeout: 60000, hookTimeout: 120000 },
})
