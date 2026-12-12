import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the dev server with mock data.
 * `npm run e2e` starts the server automatically; set E2E_BASE_URL to test a deployed build.
 */
const baseURL = process.env['E2E_BASE_URL'] ?? 'http://localhost:4300';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  // One worker locally: the dev box is small and shares RAM with other services.
  workers: process.env['CI'] ? undefined : 1,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /(navigation|team|developers|overview|orders|products|inventory|customers|discounts|store-settings|search)\.spec\.ts/ },
  ],
  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: 'npx ng serve --port 4300',
        url: baseURL,
        reuseExistingServer: !process.env['CI'],
        timeout: 120_000,
      },
});
