import { defineConfig, devices } from '@playwright/test';
import { SUT_URLS } from './utils/env';

export { SUT_URLS };

// Reuse a single ISO timestamp across main process and worker reloads
const runTimestamp = (process.env.TEST_RUN_TIMESTAMP ??= new Date().toISOString());
const runBy = '23120090';
const reportTitle = `EShop Automation Test Report - Run by: ${runBy} (${runTimestamp})`;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',

  // Avoid SQLite database lock / data conflicts by running sequentially
  fullyParallel: false,
  workers: 1,

  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },

  metadata: {
    reportTitle,
    runBy: `Run by: ${runBy}`,
    timestamp: runTimestamp,
    webUserUrl: SUT_URLS.webUser,
    webAdminUrl: SUT_URLS.webAdmin,
    apiUrl: SUT_URLS.api,
  },

  reporter: [
    ['list'],
    [
      'html',
      {
        outputFolder: 'playwright-report',
        open: 'never',
        title: reportTitle,
      },
    ],
  ],

  use: {
    baseURL: SUT_URLS.webUser,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },

  projects: [
    {
      name: 'chrome',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
      },
    },
    {
      name: 'edge',
      use: {
        ...devices['Desktop Edge'],
        channel: 'msedge',
      },
    },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
      },
    },
  ],
});
