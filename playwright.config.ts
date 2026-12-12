import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4321';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command:
        'pnpm --filter @noir-ui/grid-web preview --host 127.0.0.1 --port 4321 --ignore-lock',
      url: baseURL,
    },
    {
      command:
        'pnpm --filter @noir-ui/grid-example-next start --hostname 127.0.0.1 --port 4322',
      url: 'http://127.0.0.1:4322',
    },
  ],
});
