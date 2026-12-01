import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const base = "https://getcrm.bizgenix.ai";
const evidence = new URL("./evidence/", import.meta.url);
await mkdir(evidence, { recursive: true });

const viewports = [
  [320, 568],
  [360, 800],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];

const browser = await chromium.launch({ headless: true });
const results = [];
for (const [width, height] of viewports) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("requestfailed", (request) =>
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  const response = await page.goto(base, {
    waitUntil: "networkidle",
    timeout: 60000,
  });
  const pageData = await page.evaluate(() => {
    const entries = performance.getEntriesByType("resource");
    const nav = performance.getEntriesByType("navigation")[0];
    const resources = entries.map((entry) => ({
      name: entry.name,
      initiatorType: entry.initiatorType,
      transferSize: entry.transferSize,
      duration: entry.duration,
    }));
    const sum = (type) =>
      resources
        .filter((resource) => resource.initiatorType === type)
        .reduce((total, resource) => total + resource.transferSize, 0);
    return {
      title: document.title,
      description:
        document.querySelector('meta[name="description"]')?.content || null,
      canonical: document.querySelector('link[rel="canonical"]')?.href || null,
      robots: document.querySelector('meta[name="robots"]')?.content || null,
      headings: [...document.querySelectorAll("h1,h2,h3")].map((node) => ({
        level: node.tagName,
        text: node.textContent?.trim().replace(/\s+/g, " "),
      })),
      buttons: [...document.querySelectorAll("button")].map((node) =>
        node.textContent?.trim().replace(/\s+/g, " "),
      ),
      links: [...document.querySelectorAll("a")].map((node) => ({
        text: node.textContent?.trim().replace(/\s+/g, " "),
        href: node.href,
      })),
      imageCount: document.images.length,
      imagesMissingAlt: [...document.images]
        .filter((image) => !image.hasAttribute("alt"))
        .map((image) => image.src),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      resourceCount: resources.length,
      resourceTransferBytes: resources.reduce(
        (total, resource) => total + resource.transferSize,
        0,
      ),
      scriptTransferBytes: sum("script"),
      cssTransferBytes: sum("css"),
      imageTransferBytes: sum("img"),
      navigation: nav
        ? {
            ttfb: nav.responseStart,
            domContentLoaded: nav.domContentLoadedEventEnd,
            load: nav.loadEventEnd,
            transferSize: nav.transferSize,
            encodedBodySize: nav.encodedBodySize,
          }
        : null,
      dataLayer: Array.isArray(window.dataLayer) ? window.dataLayer : null,
      consentValue: localStorage.getItem("bizgenix-consent-v1"),
    };
  });
  await page.screenshot({
    path: fileURLToPath(new URL(`live-${width}x${height}.png`, evidence)),
    fullPage: true,
  });
  results.push({
    viewport: `${width}x${height}`,
    status: response?.status(),
    finalUrl: page.url(),
    consoleErrors,
    pageErrors,
    failedRequests,
    ...pageData,
  });
  await context.close();
}

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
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
await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
const interaction = { steps: [] };
const reject = page.getByRole("button", { name: "Reject", exact: true });
if (await reject.isVisible().catch(() => false)) {
  await reject.click();
  interaction.steps.push("Rejected optional cookies");
}
const menuButton = page.getByRole("button", { name: "Open menu" });
interaction.mobileMenuPresent = await menuButton.isVisible().catch(() => false);
if (interaction.mobileMenuPresent) {
  await menuButton.click();
  interaction.mobileNavigationVisible = await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .isVisible()
    .catch(() => false);
  await page.keyboard.press("Escape");
}
await page.getByRole("button", { name: "Book Free Demo" }).first().click();
interaction.demoDialogVisible = await page
  .getByRole("dialog")
  .isVisible()
  .catch(() => false);
interaction.demoDialogText = interaction.demoDialogVisible
  ? await page.getByRole("dialog").innerText()
  : null;
await page.screenshot({
  path: fileURLToPath(new URL("live-mobile-demo-dialog.png", evidence)),
  fullPage: true,
});
if (interaction.demoDialogVisible) await page.keyboard.press("Escape");

await page
  .locator("#plans")
  .getByRole("button", { name: "Get Plan Details" })
  .first()
  .click();
interaction.planDialogVisible = await page
  .getByRole("dialog")
  .isVisible()
  .catch(() => false);
if (interaction.planDialogVisible) {
  await page.getByRole("button", { name: "Send my enquiry" }).click();
  interaction.emptyValidationErrors = await page
    .locator(".field-error")
    .allTextContents();
  await page.getByLabel("Company name").fill("A");
  await page.getByLabel("Full name").fill("<script>alert(1)</script>");
  await page.getByLabel("Work email").fill("invalid-email");
  await page.getByLabel("Mobile (+91)", { exact: false }).fill("12");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send my enquiry" }).click();
  interaction.malformedValidationErrors = await page
    .locator(".field-error")
    .allTextContents();
  interaction.dialogStillOpenAfterMalformed = await page
    .getByRole("dialog")
    .isVisible();
}
await page.screenshot({
  path: fileURLToPath(new URL("live-mobile-form-validation.png", evidence)),
  fullPage: true,
});

interaction.liveLocalStorage = await page.evaluate(() => ({
  consent: localStorage.getItem("bizgenix-consent-v1"),
  keys: Object.keys(localStorage),
}));
await context.close();
await browser.close();

await writeFile(
  new URL("live-browser-results.json", evidence),
  JSON.stringify(
    { testedAt: new Date().toISOString(), base, results, interaction },
    null,
    2,
  ),
);
