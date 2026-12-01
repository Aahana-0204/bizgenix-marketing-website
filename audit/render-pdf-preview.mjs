import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1240, height: 1754 } });
await page.goto(
  pathToFileURL(resolve("audit/BIZGENIX_CRM_COMPLETE_AUDIT.pdf")).href,
  {
    waitUntil: "load",
  },
);
await page.waitForTimeout(2000);
console.log(await page.title());
await page.screenshot({ path: resolve("tmp/pdfs/audit-pdf-preview.png") });
await browser.close();
