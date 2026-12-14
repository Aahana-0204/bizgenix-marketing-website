import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function openSettings(page: Page) {
  await page.goto("/admin/login");
  await page
    .getByLabel("Admin email", { exact: true })
    .fill("admin@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page
    .getByRole("button", { name: "Sign in to Dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  await page.getByRole("link", { name: "Hosts", exact: true }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByLabel("Subject", { exact: true })).toBeEnabled();
}
test("settings workspace saves real templates, inserts supported variables and previews them", async ({
  page,
}) => {
  await openSettings(page);
  await expect(
    page.getByText(
      "Recipient: the Work email the client entered when booking.",
      { exact: false },
    ),
  ).toBeVisible();
  const subject = page.getByLabel("Subject", { exact: true }),
    body = page.getByRole("textbox", { name: "Email body", exact: true });
  const originalSubject = await subject.inputValue(),
    originalText = await body.inputValue();
  await subject.fill("QA-Thanks ");
  await subject.press("End");
  await page
    .getByRole("button", { name: "Insert name variable", exact: true })
    .click();
  await expect(subject).toHaveValue("QA-Thanks {{name}}");
  await body.fill("QA-Hi ");
  await body.press("End");
  await page
    .getByRole("button", { name: "Insert host variable", exact: true })
    .click();
  await expect(body).toHaveValue("QA-Hi {{host}}");
  await expect(page.getByText("QA-Thanks Alex", { exact: true })).toBeVisible();
  await expect(page.getByText("QA-Hi Khushi", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Template saved" }),
  ).toBeVisible();
  await page.reload();
  await expect(subject).toHaveValue("QA-Thanks {{name}}");
  await expect(body).toHaveValue("QA-Hi {{host}}");
  await expect(
    page.getByRole("heading", { name: "Google sales account" }),
  ).toBeVisible();
  const googleCard = page.getByRole("region", { name: "Google sales account" });
  await expect(googleCard).toContainText("Not connected");
  await expect(
    googleCard.getByRole("link", { name: "Connect Google" }),
  ).toHaveAttribute("href", "/auth/google/connect");
  const response = page.waitForResponse(
    (r) =>
      r.url().includes("/api/admin/settings/post-meeting") &&
      r.request().method() === "GET",
  );
  await page
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await response;
  await expect(subject).toHaveValue("QA-Thanks {{name}}");
  const audit = await new AxeBuilder({ page }).analyze();
  expect(
    audit.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await page.screenshot({
    path: test.info().outputPath("bizgenix-settings.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await subject.fill(originalSubject);
  await body.fill(originalText);
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Template saved" }),
  ).toBeVisible();
});
test("settings workspace rejects unsupported variables and reports reconnect status", async ({
  page,
}) => {
  await page.route("**/api/admin/google/status", (route) =>
    route.fulfill({
      json: {
        connected: false,
        configured: true,
        needsReconnect: true,
        email: "sales@example.test",
        lastErrorCode: "invalid_grant",
      },
    }),
  );
  await openSettings(page);
  const card = page.getByRole("region", { name: "Google sales account" });
  await expect(card).toContainText("Reconnect required");
  await expect(card).toContainText("invalid_grant");
  await expect(
    card.getByRole("link", { name: "Reconnect Google" }),
  ).toHaveAttribute("href", "/auth/google/connect");
  await page.getByLabel("Subject", { exact: true }).fill("QA-{{unsupported}}");
  let writes = 0;
  page.on("request", (r) => {
    if (
      r.method() === "PATCH" &&
      r.url().includes("/api/admin/settings/post-meeting")
    )
      writes++;
  });
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Unknown template variable: unsupported" }),
  ).toBeVisible();
  expect(writes).toBe(0);
});
