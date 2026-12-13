import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function login(page: import("@playwright/test").Page) {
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
  await page.getByRole("link", { name: "Settings", exact: true }).click();
}
test("dark theme persists in Mongo, styles all admin pages and portal drawers, and restores light", async ({
  page,
}) => {
  await login(page);
  const dark = page.getByRole("radio", { name: "Dark theme", exact: true }),
    light = page.getByRole("radio", { name: "Light theme", exact: true });
  await dark.click();
  await expect(dark).toBeChecked();
  await expect(page.locator(".admin-app")).toHaveCSS(
    "background-color",
    "rgb(16, 29, 23)",
  );
  let account = await (await page.request.get("/api/admin/auth/me")).json();
  expect(account.theme).toBe("dark");
  await page.reload();
  await expect(dark).toBeChecked();
  await expect(page.locator(".admin-app")).toHaveCSS(
    "background-color",
    "rgb(16, 29, 23)",
  );
  await page.screenshot({
    path: test.info().outputPath("bizgenix-settings-dark.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-admin-theme",
    "dark",
  );
  await login(page);
  await expect(dark).toBeChecked();
  const issues: unknown[] = [];
  const auditPage = async (label: string) => {
    const result = await new AxeBuilder({ page }).analyze();
    for (const violation of result.violations.filter(
      (value) => value.impact === "critical" || value.impact === "serious",
    ))
      issues.push({
        page: label,
        rule: violation.id,
        nodes: violation.nodes.map((node) => ({
          target: node.target,
          html: node.html,
          data: node.any[0]?.data,
        })),
      });
  };
  for (const name of [
    "Settings",
    "Dashboard",
    "Hosts",
    "Leads",
    "Prompts",
    "Recordings",
  ]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.locator(".admin-app")).toHaveCSS(
      "background-color",
      "rgb(16, 29, 23)",
    );
    await auditPage(name);
  }
  await page.getByRole("link", { name: "Meetings", exact: true }).click();
  await page
    .getByRole("row")
    .filter({ hasText: "Browser Test Lead" })
    .getByRole("button", { name: "View details", exact: true })
    .click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toHaveCSS("background-color", "rgb(27, 44, 35)");
  await auditPage("Confirmed meeting drawer");
  await page.screenshot({
    path: test.info().outputPath("bizgenix-meeting-dark.png"),
  });
  await page.keyboard.press("Escape");
  await page
    .getByRole("row")
    .filter({ hasText: "Analyzed Test Lead" })
    .getByRole("button", { name: "View details", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByText("Buyer is evaluating CRM now.", { exact: true })
      .first(),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByText("Transcript", { exact: true })
    .click();
  await auditPage("Analysis drawer");
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await light.click();
  await expect(light).toBeChecked();
  await expect(page.locator(".admin-app")).toHaveCSS(
    "background-color",
    "rgb(246, 249, 247)",
  );
  account = await (await page.request.get("/api/admin/auth/me")).json();
  expect(account.theme).toBe("light");
  expect(issues).toEqual([]);
});
test("theme preferences reject anonymous and cross-origin writes and keep the previous theme after failure", async ({
  page,
  request,
}) => {
  expect(
    (
      await request.patch("/api/admin/auth/preferences", {
        headers: { Origin: "http://localhost:3110" },
        data: { theme: "dark" },
      })
    ).status(),
  ).toBe(401);
  await login(page);
  const light = page.getByRole("radio", { name: "Light theme", exact: true });
  await light.click();
  expect(
    (
      await page.request.patch("/api/admin/auth/preferences", {
        headers: { Origin: "https://untrusted.example" },
        data: { theme: "dark" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.patch("/api/admin/auth/preferences", {
        headers: { Origin: "http://localhost:3110" },
        data: { theme: "dark", userId: "someone-else" },
      })
    ).status(),
  ).toBe(422);
  await page.route("**/api/admin/auth/preferences", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "QA preference save failed" },
    }),
  );
  await page.getByRole("radio", { name: "Dark theme", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "QA preference save failed" }),
  ).toBeVisible();
  await expect(light).toBeChecked();
  await expect(page.locator(".admin-app")).toHaveCSS(
    "background-color",
    "rgb(246, 249, 247)",
  );
});
