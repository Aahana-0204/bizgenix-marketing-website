import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1366, height: 768 },
});
const page = await context.newPage();
const requests = [];
page.on("request", (request) => {
  if (
    /googletagmanager|google-analytics|facebook|doubleclick/i.test(
      request.url(),
    )
  ) {
    requests.push({ url: request.url(), method: request.method() });
  }
});
await page.route("**/api/leads", async (route) => {
  await route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({
      error: "Audit interception: no live lead was created.",
    }),
  });
});
await page.route("**/api/bookings", async (route) => {
  await route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({
      error: "Audit interception: no live booking was created.",
    }),
  });
});
await page.goto(
  "https://getcrm.bizgenix.ai/?utm_source=audit&utm_medium=test&utm_campaign=tracking_qa",
  { waitUntil: "networkidle", timeout: 60000 },
);
const before = await page.evaluate(() => ({
  dataLayer: window.dataLayer,
  consent: localStorage.getItem("bizgenix-consent-v1"),
  gtmScripts: [...document.scripts].map((script) => script.src).filter(Boolean),
}));
await page.getByRole("button", { name: "Accept", exact: true }).click();
await page.waitForTimeout(2000);
await page
  .getByRole("button", { name: "Book Free Demo", exact: true })
  .first()
  .click();
await page.waitForTimeout(1000);
const after = await page.evaluate(() => ({
  dataLayer: window.dataLayer,
  consent: localStorage.getItem("bizgenix-consent-v1"),
  gtmScripts: [...document.scripts].map((script) => script.src).filter(Boolean),
  cookies: document.cookie,
}));
await writeFile(
  new URL("./evidence/live-tracking-results.json", import.meta.url),
  JSON.stringify(
    { testedAt: new Date().toISOString(), before, after, requests },
    null,
    2,
  ),
);
await context.close();
await browser.close();
