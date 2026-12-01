import { chromium } from "@playwright/test";

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
await page.route("**/api/leads", async (route) => route.abort());
await page.route("**/api/bookings", async (route) => route.abort());
await page.goto("https://getcrm.bizgenix.ai", {
  waitUntil: "networkidle",
  timeout: 60000,
});
const reject = page.getByRole("button", { name: "Reject", exact: true });
if (await reject.isVisible().catch(() => false)) await reject.click();
await page.getByRole("button", { name: "Book Free Demo" }).first().click();
await page.getByRole("dialog").waitFor({ state: "visible" });
await page.waitForTimeout(5000);
console.log(await page.getByRole("dialog").innerText());
await page.screenshot({
  path: "audit/evidence/live-mobile-demo-error.png",
  fullPage: false,
});
await context.close();
await browser.close();
