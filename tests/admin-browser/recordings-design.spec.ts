import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("recordings workspace switches views, refreshes and opens the linking drawer", async ({
  page,
}) => {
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
  await page.getByRole("link", { name: "Recordings", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Recordings", exact: true }),
  ).toBeVisible();
  const row = page
    .getByRole("row")
    .filter({ hasText: "Unmatched Browser Recording" });
  await expect(row).toContainText("NO_GOOGLE_MEET_LINK");
  await page.screenshot({
    path: test.info().outputPath("bizgenix-recordings.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Matched", exact: true }).click();
  await expect(page.getByText("No matched recordings yet.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Matched", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page
    .getByRole("button", { name: "Needs attention", exact: true })
    .click();
  await expect(row).toBeVisible();
  const response = page.waitForResponse(
    (r) => r.url().includes("/api/admin/recordings?") && r.status() === 200,
  );
  await page
    .getByRole("button", { name: "Refresh recordings", exact: true })
    .click();
  await response;
  await expect(row).toBeVisible();
  const audit = await new AxeBuilder({ page }).analyze();
  expect(
    audit.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await row.getByRole("button", { name: "Link recording" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Unmatched Browser Recording", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog
      .getByRole("combobox", { name: "Meeting", exact: true })
      .getByRole("option", { name: /Browser Test Lead/ }),
  ).toBeAttached();
  await dialog.getByLabel("Link using").selectOption("event");
  await expect(dialog.getByLabel("Google event ID")).toBeVisible();
  const drawerAudit = await new AxeBuilder({ page }).analyze();
  expect(
    drawerAudit.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await page.screenshot({
    path: test.info().outputPath("bizgenix-recording-link.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
