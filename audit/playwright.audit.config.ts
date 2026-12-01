import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";
import base from "../playwright.config";

export default defineConfig({
  ...base,
  testDir: resolve("tests/e2e"),
  outputDir: resolve("audit/evidence/local-e2e"),
  reporter: "list",
  workers: 2,
  projects: base.projects?.map((project) => ({
    ...project,
    use: {
      ...project.use,
      launchOptions: {
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
      },
    },
  })),
  webServer: {
    ...base.webServer!,
    cwd: process.cwd(),
    reuseExistingServer: false,
  },
});
