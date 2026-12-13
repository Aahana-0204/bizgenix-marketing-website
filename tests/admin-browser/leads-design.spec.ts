import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function signIn(page: Page) {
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
  await page.getByRole("link", { name: "Leads", exact: true }).click();
}
const today = () =>
  new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

test("lead directory and detail drawer show real contact, host and consent data", async ({
  page,
}) => {
  await signIn(page);
  if (test.info().project.name === "desktop")
    await page.setViewportSize({ width: 1440, height: 1000 });
  const row = page.getByRole("row").filter({ hasText: "Browser Test Lead" });
  await expect(row).toContainText("Khushi");
  await expect(row).toContainText("Recorded");
  for (const name of [
    "Company",
    "Name",
    "Work email",
    "Mobile",
    "Status",
    "Assigned host",
    "Meeting date",
    "Consent",
    "Created",
  ])
    await expect(
      page.getByRole("columnheader", { name, exact: true }),
    ).toBeAttached();
  const directoryAudit = await new AxeBuilder({ page }).analyze();
  expect(
    directoryAudit.violations.filter(
      (entry) => entry.impact === "critical" || entry.impact === "serious",
    ),
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("bizgenix-leads.png"),
    scale: "css",
  });
  const trigger = row.getByRole("button", {
    name: "Example Company",
    exact: true,
  });
  await trigger.click();
  const drawer = page.getByRole("dialog");
  await expect(
    drawer.getByRole("heading", { name: "Example Company", exact: true }),
  ).toBeVisible();
  await expect(drawer).toContainText("guest@example.test");
  await expect(drawer).toContainText("+919876543210");
  await expect(drawer).toContainText("Khushi");
  await expect(drawer).toContainText("Consent recorded");
  await expect(
    drawer.getByRole("link", { name: "View linked meeting", exact: true }),
  ).toHaveAttribute("href", "/admin/meetings?meeting=browser-meeting");
  const drawerAudit = await new AxeBuilder({ page }).analyze();
  expect(
    drawerAudit.violations.filter(
      (entry) => entry.impact === "critical" || entry.impact === "serious",
    ),
  ).toEqual([]);
  await expect(
    drawer.getByRole("link", { name: "View linked meeting", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: test.info().outputPath("bizgenix-lead-drawer.png"),
    scale: "css",
  });
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await drawer
    .getByRole("link", { name: "View linked meeting", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/meetings\?meeting=browser-meeting/);
  await expect(
    page
      .getByRole("dialog")
      .getByRole("region", { name: "Meeting details", exact: true }),
  ).toContainText("Browser Test Lead");
});

test("lead search, status and creation-date filters work with empty-state recovery", async ({
  page,
}) => {
  await signIn(page);
  const search = page.getByRole("searchbox", {
    name: "Search leads",
    exact: true,
  });
  await search.fill("Analyzed Test Lead");
  await expect(
    page.getByRole("row").filter({ hasText: "Analyzed Test Lead" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Browser Test Lead" }),
  ).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("NEW");
  await expect(
    page.getByRole("heading", {
      name: "No leads match these filters.",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await expect(search).toHaveValue("");
  await expect(
    page.getByRole("row").filter({ hasText: "Browser Test Lead" }),
  ).toBeVisible();
  await page.getByLabel("Created from", { exact: true }).fill(today());
  await page.getByLabel("Created to", { exact: true }).fill(today());
  const response = await page.request.get(
    `/api/admin/leads?from=${today()}&to=${today()}`,
  );
  const result = await response.json();
  expect(response.status()).toBe(200);
  await expect(
    page.getByText(`${result.total} leads - Page 1`, { exact: true }),
  ).toBeVisible();
  const future = new Date(`${today()}T12:00:00Z`);
  future.setUTCDate(future.getUTCDate() + 1);
  await page.getByLabel("Created to", { exact: true }).fill("");
  await page
    .getByLabel("Created from", { exact: true })
    .fill(future.toISOString().slice(0, 10));
  await expect(
    page.getByRole("heading", {
      name: "No leads match these filters.",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await expect(page.getByLabel("Created from", { exact: true })).toHaveValue(
    "",
  );
  await expect(page.getByLabel("Created to", { exact: true })).toHaveValue("");
  await expect(
    page.getByRole("row").filter({ hasText: "Browser Test Lead" }),
  ).toBeVisible();
});
