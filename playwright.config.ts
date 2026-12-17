import { defineConfig, devices } from '@playwright/test';
// Perfil iPhone 13 (viewport, touch, DPR) mas em Chromium: o WebKit não é necessário no CI.
const iphone = { ...devices['iPhone 13'] } as Record<string, unknown>;
delete iphone.defaultBrowserType;

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    ...iphone,
    browserName: 'chromium',
    baseURL: 'http://localhost:4173/',
    trace: 'off'
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});
