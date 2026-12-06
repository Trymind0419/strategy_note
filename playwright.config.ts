import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  // bun test와 겹치지 않도록 E2E 파일은 *.e2e.ts
  testMatch: '**/*.e2e.ts',
  timeout: 30_000,
  // 설치된 Chrome을 사용한다 (Playwright 전용 브라우저 다운로드 불필요). 다른 PC는 PW_CHANNEL로 바꿀 수 있다
  use: { baseURL: 'http://localhost:9100', trace: 'retain-on-failure', channel: process.env.PW_CHANNEL ?? 'chrome' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, channel: process.env.PW_CHANNEL ?? 'chrome' } },
  ],
  webServer: [
    { command: 'bun run --cwd svr start', url: 'http://localhost:9101/api/health', reuseExistingServer: true },
    { command: 'bun run --cwd app dev', url: 'http://localhost:9100', reuseExistingServer: true },
  ],
});
