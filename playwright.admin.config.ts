import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/admin-browser",
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://localhost:3110", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command: "node scripts/admin-test-server.mjs",
    url: "http://localhost:3110/admin/login",
    reuseExistingServer: false,
    timeout: 180000,
  },
});
