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

test("branded dashboard renders Mongo metrics accessibly without mobile overflow", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/dashboard");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Loading upcoming meetings…")).not.toBeVisible();
  const response = await page.request.get(
    "/api/admin/dashboard?from=2020-01-01&to=2099-12-31",
  );
  const data = await response.json();
  expect(data.overview.activeHosts).toBeGreaterThan(0);
  expect(
    data.upcoming.some(
      (meeting: { _id: string }) => meeting._id === "browser-meeting",
    ),
  ).toBe(true);
  const logo = page.getByRole("img", { name: "Bizgenix AI", exact: true });
  await expect(logo).toBeVisible();
  await expect
    .poll(() => logo.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator(".admin-app")).toHaveCSS(
    "background-color",
    "rgb(246, 249, 247)",
  );
  await expect(
    page.getByRole("link", { name: "Dashboard", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Upcoming meetings" }),
  ).toBeVisible();
  await expect(page.getByText(/Demo Desk|Aarav|Acme Inc/)).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
  const a11y = await new AxeBuilder({ page }).analyze();
  expect(
    a11y.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await expect(page.locator(".admin-stat.blue > strong")).toHaveCSS(
    "color",
    "rgb(30, 64, 175)",
  );
  if (test.info().project.name === "mobile") {
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: viewport.height });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true);
    await page.setViewportSize(viewport);
  }
  await page.screenshot({
    path: test.info().outputPath("bizgenix-dashboard.png"),
    fullPage: test.info().project.name === "desktop",
    scale: "css",
  });
});

test("workspace search opens the existing meetings filter", async ({
  page,
}) => {
  await signIn(page);
  const search = page.getByRole("searchbox", { name: "Search all meetings" });
  await search.fill("Analyzed Test Lead");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/admin\/meetings\?search=Analyzed/);
  await expect(
    page.getByRole("row").filter({ hasText: "Analyzed Test Lead" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Browser Test Lead" }),
  ).toHaveCount(0);
});

test("light meetings design keeps real filters, Meet links and empty-state recovery working", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/meetings");
  await expect(
    page.getByRole("row").filter({ hasText: "Browser Test Lead" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Meetings filters" }),
  ).toHaveCSS("background-color", "rgb(255, 255, 255)");
  for (const name of [
    "Date & time · IST ↓",
    "Company",
    "Client",
    "Host",
    "Status",
    "Verdict",
    "Countdown / Meet",
    "Actions",
  ]) {
    await expect(
      page.getByRole("columnheader", { name, exact: true }),
    ).toBeAttached();
  }
  const countdown = page.getByRole("timer", {
    name: "Time until meeting for Example Company",
    exact: true,
  });
  await expect(countdown).toContainText("Starts in");
  await expect(
    page.getByRole("link", {
      name: "Join now for Example Company",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Analyzed Test Lead" })
      .locator("td")
      .nth(1),
  ).toHaveCSS("white-space", "normal");
  if (test.info().project.name === "desktop") {
    await expect(page.locator(".admin-meetings-table")).toHaveCSS(
      "overflow-x",
      "auto",
    );
    expect(
      await page
        .locator(".admin-meetings-table")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  const a11y = await new AxeBuilder({ page }).analyze();
  expect(
    a11y.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await page.screenshot({
    path: test.info().outputPath("bizgenix-meetings-light.png"),
    fullPage: test.info().project.name === "desktop",
    scale: "css",
  });
  await page
    .getByRole("searchbox", { name: "Search meetings", exact: true })
    .fill("QA-no-matching-lead-8f6ac");
  await expect(
    page.getByRole("heading", { name: "No meetings match these filters." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await expect(
    page.getByRole("row").filter({ hasText: "Browser Test Lead" }),
  ).toBeVisible();
  await expect(
    page.getByRole("searchbox", { name: "Search meetings", exact: true }),
  ).toHaveValue("");
});
