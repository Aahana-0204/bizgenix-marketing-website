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
test("guards all admin API routes and protected pages", async ({
  request,
  page,
}) => {
  for (const path of [
    "hosts",
    "meetings",
    "leads",
    "availability",
    "google/status",
    "unknown",
    "auth/me",
  ]) {
    const response = await request.get(`/api/admin/${path}`);
    expect(response.status()).toBe(401);
  }
  await page.goto("/admin/hosts");
  await expect(page).toHaveURL(/\/admin\/login/);
});
test("signs in, edits hosts and reports Google connection errors", async ({
  page,
  context,
}) => {
  await signIn(page);
  await expect(
    page.getByRole("heading", { name: "Hosts", exact: true }),
  ).toBeVisible();
  const cookie = (await context.cookies()).find(
    (c) => c.name === "bizgenix-admin",
  );
  expect(cookie?.httpOnly).toBe(true);
  await page.getByRole("button", { name: "Add host", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Test Browser Host");
  await dialog
    .getByLabel("Email", { exact: true })
    .fill(`browser-${test.info().project.name}@example.test`);
  await dialog
    .getByLabel("Google Calendar ID")
    .fill(`browser-${test.info().project.name}@example.test`);
  await dialog.getByLabel("Meeting duration").selectOption("60");
  // This isolated browser server deliberately has no Google credentials.
  // An unconnected calendar may be saved as a draft, but cannot be activated.
  await dialog.getByLabel("Active host").uncheck();
  await dialog.getByRole("button", { name: "Save host" }).click();
  await expect(dialog).not.toBeVisible();
  const row = page
    .getByRole("article")
    .filter({ hasText: `browser-${test.info().project.name}@example.test` });
  await expect(row).toContainText("60 minutes");
  await row.getByRole("button", { name: "Test access" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "CALENDAR_NOT_CONNECTED" }),
  ).toBeVisible();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Active host").uncheck();
  await dialog.getByRole("button", { name: "Save host" }).click();
  await expect(row).toContainText("Inactive");
  await page.screenshot({
    path: `test-results/admin-hosts-${test.info().project.name}.png`,
    fullPage: true,
  });
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(
    accessibility.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
});
test("opens meeting details and follows leads to their meeting", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("link", { name: "Meetings", exact: true }).click();
  await page.getByRole("button", { name: "View details" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Browser Test Lead");
  await page.screenshot({
    path: `test-results/admin-meeting-${test.info().project.name}.png`,
    fullPage: true,
  });
  await expect(
    page.getByRole("link", { name: "Open Google Meet" }),
  ).toHaveAttribute("href", "https://meet.google.com/test");
  await page.getByRole("button", { name: "Change host or reschedule" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "CALENDAR_NOT_CONNECTED",
  );
  await page
    .getByRole("button", { name: "Cancel reschedule", exact: true })
    .click();
  await page.getByRole("button", { name: "Close details" }).click();
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Leads", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/admin-leads-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page
    .getByRole("row")
    .filter({ hasText: "Browser Test Lead" })
    .getByRole("link")
    .click();
  await expect(page.getByRole("dialog")).toContainText("Example Company");
});
test("rejects cross-origin writes and signs out", async ({ page }) => {
  await signIn(page);
  const response = await page.request.post("/api/admin/hosts", {
    headers: { Origin: "https://untrusted.example" },
    data: {},
  });
  expect(response.status()).toBe(403);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await page.request.get("/api/admin/hosts")).status()).toBe(401);
});

test("website enquiries appear in Mongo-backed admin leads", async ({
  page,
}) => {
  await signIn(page);
  const email = `website-${test.info().project.name}@example.test`;
  const response = await page.request.post("/api/leads", {
    headers: { Origin: "http://localhost:3110" },
    data: {
      kind: "DEMO_BOOKING",
      full_name: "Website Form Test",
      company_name: "Website Form Company",
      work_email: email,
      mobile: "9876543210",
      consent: true,
      analytics_consent: false,
      website: "",
    },
  });
  expect(response.status()).toBe(200);
  const saved = await response.json();
  expect(saved.preview).toBe(false);
  const list = await page.request.get(
    `/api/admin/leads?search=${encodeURIComponent(email)}`,
  );
  expect((await list.json()).leads[0]._id).toBe(saved.leadId);
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const availability = await page.request.get(`/api/availability?date=${date}`);
  expect(availability.status()).toBe(503);
  expect((await availability.json()).code).toBe("CALENDAR_NOT_CONNECTED");
});
