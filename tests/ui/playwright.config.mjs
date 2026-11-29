import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: '.', testMatch: 'paid-sales.spec.mjs', workers: 1, timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:3000', viewport: { width: 1440, height: 1300 }, colorScheme: 'dark' },
  webServer: {
    command: 'node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3000',
    cwd: '../../../financeiro-3d-preview',
    url: 'http://127.0.0.1:3000', timeout: 180000, reuseExistingServer: false,
    stdout: 'pipe', stderr: 'pipe',
  },
  reporter: [['list']],
})
