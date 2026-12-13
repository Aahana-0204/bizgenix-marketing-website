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
}
function nextTuesday() {
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const date = new Date(`${today}T12:00:00Z`);
  while (date.getUTCDay() !== 2) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

test("host cards open a responsive editor with a live rules preview", async ({
  page,
}) => {
  await signIn(page);
  if (test.info().project.name === "desktop")
    await page.setViewportSize({ width: 1440, height: 1000 });
  const card = page.getByRole("article", { name: "Khushi host", exact: true });
  await expect(
    card.getByRole("heading", { name: "Khushi", exact: true }),
  ).toBeVisible();
  await expect(card).toContainText("Calendar access not checked this session");
  await page.screenshot({
    path: test.info().outputPath("bizgenix-host-cards.png"),
    scale: "css",
  });
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const preview = dialog.getByRole("complementary", {
    name: "Host schedule preview",
    exact: true,
  });
  await expect(preview).toContainText("Rule preview only");
  await expect(
    preview.getByRole("cell", { name: "Break", exact: true }).first(),
  ).toBeAttached();
  await dialog
    .getByRole("combobox", { name: "Meeting duration", exact: true })
    .selectOption("60");
  await expect(preview).toContainText("60-minute schedule windows");
  const before = await preview
    .getByRole("cell", { name: "Work", exact: true })
    .count();
  await dialog.getByRole("checkbox", { name: "Mon", exact: true }).uncheck();
  await expect
    .poll(() =>
      preview.getByRole("cell", { name: "Work", exact: true }).count(),
    )
    .toBeLessThan(before);
  await dialog.getByRole("button", { name: "Add time off" }).click();
  await dialog
    .getByLabel("From", { exact: true })
    .fill(`${nextTuesday()}T00:00`);
  await dialog
    .getByLabel("Until", { exact: true })
    .fill(`${nextTuesday()}T23:59`);
  await expect(
    preview.getByRole("cell", { name: "Leave", exact: true }).first(),
  ).toBeAttached();
  if (test.info().project.name === "mobile")
    await dialog
      .getByRole("button", { name: "View schedule preview", exact: true })
      .click();
  await expect(
    preview.getByRole("heading", { name: "Live preview", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save host", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  const a11y = await new AxeBuilder({ page }).analyze();
  expect(
    a11y.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  if (test.info().project.name === "desktop")
    await dialog.locator(".admin-drawer-body").evaluate((el) => {
      el.scrollTop = 0;
    });
  await page.screenshot({
    path: test.info().outputPath("bizgenix-host-editor.png"),
    scale: "css",
  });
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const saved = (
    await (await page.request.get("/api/admin/hosts")).json()
  ).hosts.find((host: { name: string }) => host.name === "Khushi");
  expect(saved.availability.slotDuration).toBe(30);
  expect(saved.availability.workingDays).toContain(1);
});

test("card activation fails closed and calendar badge follows the actual test response", async ({
  page,
}) => {
  await signIn(page);
  const email = `qa-card-${test.info().project.name}@example.test`;
  await page.getByRole("button", { name: "Add host", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Name", { exact: true }).fill("QA-Card Host");
  await form.getByLabel("Email", { exact: true }).fill(email);
  await form.getByLabel("Active host", { exact: true }).uncheck();
  await form.getByRole("button", { name: "Save host", exact: true }).click();
  await expect(form).not.toBeVisible();
  const host = (
    await (await page.request.get("/api/admin/hosts")).json()
  ).hosts.find((value: { email: string }) => value.email === email);
  expect(host).toBeTruthy();
  try {
    await page.reload();
    const card = page.getByRole("article", {
      name: "QA-Card Host host",
      exact: true,
    });
    await card
      .getByRole("checkbox", { name: "Active for booking", exact: true })
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: "CALENDAR_NOT_CONNECTED" }),
    ).toContainText("CALENDAR_NOT_CONNECTED");
    await expect(
      card.getByRole("checkbox", { name: "Active for booking", exact: true }),
    ).not.toBeChecked();
    await card
      .getByRole("button", { name: "Test access", exact: true })
      .click();
    await expect(card).toContainText("Calendar access unavailable");
    await page.route(`**/api/admin/hosts/${host._id}/test-calendar`, (route) =>
      route.fulfill({ json: { ok: true, message: "QA calendar is shared." } }),
    );
    await card
      .getByRole("button", { name: "Test access", exact: true })
      .click();
    await expect(card).toContainText("Calendar access verified");
    await expect(
      card.getByRole("checkbox", { name: "Active for booking", exact: true }),
    ).not.toBeChecked();
  } finally {
    await page.goto("/admin/hosts");
    await page
      .getByRole("article", { name: "QA-Card Host host", exact: true })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete host", exact: true })
      .click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
  }
});
