import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:8010',
    headless: true,
  },
  webServer: {
    command: 'python server.py 8010',
    url: 'http://127.0.0.1:8010',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
