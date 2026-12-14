import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { indiaDate } from "../../src/domain/scheduling";
test("dashboard prioritizes live meetings, filters hosts and ranges, and follows real meeting links", async ({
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
  const meetings = page.getByRole("region", {
    name: "Upcoming meetings",
    exact: true,
  });
  await expect(
    meetings.getByRole("link", {
      name: "View meeting for Example Company",
      exact: true,
    }),
  ).toBeVisible();
  const join = meetings.getByRole("link", {
    name: "Join Meet for Example Company",
    exact: true,
  });
  const countdown = meetings.getByRole("timer", {
    name: "Time until meeting for Example Company",
  });
  await expect(countdown).toContainText("Starts in");
  await expect(join).toHaveCount(0);
  const hosts = page.getByRole("group", {
    name: "Filter upcoming meetings by host",
    exact: true,
  });
  const filterResponse = page.waitForResponse(
    (r) =>
      r.url().includes("/api/admin/dashboard?") && r.url().includes("hostId="),
  );
  await hosts.getByRole("button", { name: "Pranesh", exact: true }).click();
  await filterResponse;
  await expect(
    meetings.getByRole("heading", {
      name: "No upcoming meetings",
      exact: true,
    }),
  ).toBeVisible();
  await hosts.getByRole("button", { name: "All hosts", exact: true }).click();
  await expect(countdown).toBeVisible();
  const rangeResponse = page.waitForResponse(
    (r) => r.url().includes("/api/admin/dashboard?") && r.status() === 200,
  );
  await page.getByRole("button", { name: "30 days", exact: true }).click();
  const rangeData = await (await rangeResponse).json();
  expect(rangeData.to).toBe(indiaDate());
  expect(
    Math.round(
      (Date.parse(rangeData.to) - Date.parse(rangeData.from)) / 86400000,
    ),
  ).toBe(29);
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  await page
    .getByLabel("Meeting date from / IST", { exact: true })
    .fill("2020-01-01");
  const custom = page.waitForResponse((r) => r.url().includes("to=2099-12-31"));
  await page.getByLabel("Through", { exact: true }).fill("2099-12-31");
  await custom;
  await expect(
    page.getByRole("img", {
      name: "1 interested, 0 not interested, 0 unclear",
      exact: true,
    }),
  ).toBeVisible();
  const actions = page.getByRole("region", {
    name: "Action required",
    exact: true,
  });
  await expect(
    actions.getByRole("link", { name: "Connect Google", exact: true }),
  ).toHaveAttribute("href", "/auth/google/connect");
  await expect(actions).toContainText("1 unmatched recording");
  const update = page.waitForResponse(
    (r) => r.url().includes("/api/admin/dashboard?") && r.status() === 200,
  );
  await page
    .getByRole("button", { name: "Refresh dashboard", exact: true })
    .click();
  await update;
  await expect(countdown).toBeVisible();
  const audit = await new AxeBuilder({ page }).analyze();
  expect(
    audit.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("bizgenix-dashboard-redesign.png"),
    fullPage: true,
  });
  await meetings
    .getByRole("link", {
      name: "View meeting for Example Company",
      exact: true,
    })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Browser Test Lead");
});
