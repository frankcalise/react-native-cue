import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:8129';
export default defineConfig({
  testDir: 'e2e',
  timeout: 18000,
  workers: 1,
  use: {
    baseURL,
    channel: process.env.CUE_BROWSER,
    viewport: { width: 1152, height: 760 },
    actionTimeout: 5000,
  },
  webServer: {
    command:
      'pnpm --dir example exec expo export -p web && pnpm exec sirv example/dist --single --host 127.0.0.1 --port 8129',
    url: baseURL,
    timeout: 120000,
    reuseExistingServer: !!process.env.CUE_REUSE_SERVER,
  },
});
