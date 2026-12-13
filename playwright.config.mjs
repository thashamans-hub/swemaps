import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:8010',
    headless: true,
  },
  webServer: {
    // Cross-platform: Windows uses the `py` launcher (`python` may be the
    // Microsoft Store stub); Linux/CI use `python`/`python3`.
    command: 'py server.py 8010 || python3 server.py 8010 || python server.py 8010',
    url: 'http://127.0.0.1:8010',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
