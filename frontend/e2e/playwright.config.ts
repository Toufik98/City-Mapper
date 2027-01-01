import { defineConfig, devices } from '@playwright/test';

// By default, tests the development server, with the engine expected on port 8080.
// E2E_BASE_URL targets a running site instead, such as http://127.0.0.1:18400/projects/city-mapper/
const baseURL = process.env['E2E_BASE_URL'];

export default defineConfig({
  testDir: './specs',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  workers: process.env['CI'] ? 1 : 2,
  reporter: 'list',

  use: {
    baseURL: baseURL ?? 'http://localhost:4200/',
    locale: 'fr-FR',
    screenshot: 'only-on-failure',
  },

  projects: [
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],

  webServer: baseURL
    ? undefined
    : { command: 'npm run start', port: 4200, reuseExistingServer: !process.env['CI'], timeout: 120000 },
});
