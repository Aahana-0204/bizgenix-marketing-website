import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/qa-browser",
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile: `${process.env.QA_EVIDENCE_DIR || "audit/qa-2026-12-12"}/browser-results.json`,
      },
    ],
  ],
  use: { baseURL: "http://localhost:3112", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command: "node scripts/qa-browser-server.mjs",
    url: "http://localhost:3112/admin/login",
    reuseExistingServer: false,
    timeout: 180000,
  },
});
