import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 50000,
  use: { baseURL: 'http://127.0.0.1:4617', viewport: { width: 1440, height: 900 }, locale: 'ru-RU', timezoneId: 'Asia/Yekaterinburg' },
  webServer: { command: 'pnpm exec vite --host 127.0.0.1 --port 4617 --strictPort', url: 'http://127.0.0.1:4617', reuseExistingServer: true }
})
