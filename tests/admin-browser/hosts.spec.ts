import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.beforeEach(async ({ page }) => {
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
  await expect(page).toHaveURL(/admin\/dashboard/);
  await page.getByRole("link", { name: "Hosts", exact: true }).click();
});
test("tests an unsaved engineer calendar and saves disconnected details as inactive", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Add host", exact: true }).click();
  const drawer = page.getByRole("dialog");
  const steps = drawer.getByRole("list", { name: "Calendar connection steps" });
  await expect(steps.getByRole("listitem")).toHaveCount(7);
  await expect(steps).toContainText("engineer's Google account");
  await expect(steps).toContainText("calendar-sharing email");
  await expect(steps).toContainText("Integrate calendar");
  await expect(steps).toContainText("sales@example.test");
  await drawer.getByLabel("Name", { exact: true }).fill("QA-Draft Engineer");
  const email = `qa-draft-${test.info().project.name}@example.test`;
  await drawer.getByLabel("Email", { exact: true }).fill(email);
  await expect(drawer.getByLabel("Google Calendar ID")).toHaveValue(email);
  await expect(drawer).toContainText("sales@example.test");
  await expect(
    drawer.getByRole("link", { name: "Connect sales Google account" }),
  ).toHaveAttribute("href", "/auth/google/connect");
  await drawer
    .getByLabel("Google Calendar ID")
    .fill(
      `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(email)}&ctz=Asia%2FKolkata`,
    );
  await drawer
    .getByRole("button", { name: "Test calendar access", exact: true })
    .click();
  await expect(drawer.getByRole("alert")).toContainText(
    "CALENDAR_NOT_CONNECTED",
  );
  await expect(drawer.getByRole("alert")).toBeInViewport();
  await drawer.getByRole("button", { name: "Save host", exact: true }).click();
  await expect(drawer.getByRole("alert")).toContainText(
    "CALENDAR_NOT_CONNECTED",
  );
  await expect(drawer.getByRole("alert")).toBeInViewport();
  await expect(drawer).toBeVisible();
  const before = (await (await page.request.get("/api/admin/hosts")).json())
    .hosts;
  expect(before.some((h: { email: string }) => h.email === email)).toBe(false);
  await drawer.getByLabel("Active host").uncheck();
  await drawer.getByRole("button", { name: "Save host", exact: true }).click();
  await expect(drawer).not.toBeVisible();
  const row = page.getByRole("article").filter({ hasText: email });
  await expect(row).toContainText("Inactive");
  await expect(row).not.toContainText("calendar/embed");
});
test("shows verified draft access and invalidates it when the calendar changes", async ({
  page,
}) => {
  const ids: string[] = [];
  await page.route("**/api/admin/hosts/test-calendar", (route) => {
    const { calendarId } = route.request().postDataJSON();
    ids.push(calendarId);
    return route.fulfill({
      json: {
        ok: true,
        calendarId,
        message: "Sales account can read this calendar's availability.",
      },
    });
  });
  await page.getByRole("button", { name: "Add host", exact: true }).click();
  const drawer = page.getByRole("dialog");
  await drawer
    .getByLabel("Google Calendar ID")
    .fill(
      "https://calendar.google.com/calendar/embed?src=qa-shared%40example.test&ctz=Asia%2FKolkata",
    );
  await drawer
    .getByRole("button", { name: "Test calendar access", exact: true })
    .click();
  await expect(drawer.getByRole("status")).toContainText(
    "Calendar access verified",
  );
  expect(ids).toEqual(["qa-shared@example.test"]);
  await expect(drawer.getByLabel("Google Calendar ID")).toHaveValue(
    "qa-shared@example.test",
  );
  await page.screenshot({
    path: test.info().outputPath("host-calendar-connect.png"),
    fullPage: true,
  });
  const audit = await new AxeBuilder({ page }).analyze();
  expect(
    audit.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
  await drawer.getByLabel("Google Calendar ID").fill("qa-other@example.test");
  await expect(
    drawer.getByText("Calendar access verified.", { exact: false }),
  ).toHaveCount(0);
});
test("edits deletes and restores an engineer through protected Mongo APIs", async ({
  page,
}) => {
  const email = `qa-remove-${test.info().project.name}@example.test`;
  await page.getByRole("button", { name: "Add host", exact: true }).click();
  let drawer = page.getByRole("dialog");
  await drawer.getByLabel("Name", { exact: true }).fill("QA-Remove Engineer");
  await drawer.getByLabel("Email", { exact: true }).fill(email);
  await drawer.getByLabel("Active host").uncheck();
  await drawer.getByRole("button", { name: "Save host", exact: true }).click();
  await expect(drawer).not.toBeVisible();
  const row = page.getByRole("article").filter({ hasText: email });
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  drawer = page.getByRole("dialog");
  await drawer.getByLabel("Name", { exact: true }).fill("QA-Updated Engineer");
  await drawer.getByRole("button", { name: "Save host", exact: true }).click();
  await expect(drawer).not.toBeVisible();
  await expect(row).toContainText("QA-Updated Engineer");
  await row.getByRole("button", { name: "Delete", exact: true }).click();
  drawer = page.getByRole("dialog");
  await expect(drawer).toContainText(
    "Existing meetings, invitations and calendar events will stay in place.",
  );
  await drawer
    .getByRole("button", { name: "Delete host", exact: true })
    .click();
  await expect(drawer).not.toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByLabel("Show deleted hosts").check();
  await expect(row).toContainText("Deleted");
  await row.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(row).toContainText("Inactive");
  const saved = (
    await (await page.request.get("/api/admin/hosts")).json()
  ).hosts.find((h: { email: string }) => h.email === email);
  expect(saved.deletedAt).toBeNull();
  expect(saved.isActive).toBe(false);
});
test("guards calendar draft deletion restoration and removed-host listings", async ({
  browser,
}) => {
  const context = await browser.newContext();
  try {
    for (const [path, method] of [
      ["hosts/test-calendar", "post"],
      ["hosts/QA-id", "delete"],
      ["hosts/QA-id/restore", "post"],
    ] as const) {
      const response = await context.request[method](
        `http://localhost:3110/api/admin/${path}`,
        {
          headers: { Origin: "http://localhost:3110" },
          data: { calendarId: "qa@example.test" },
        },
      );
      expect(response.status()).toBe(401);
    }
    expect(
      (
        await context.request.get(
          "http://localhost:3110/api/admin/hosts?includeRemoved=true",
        )
      ).status(),
    ).toBe(401);
  } finally {
    await context.close();
  }
});
