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
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Invite account", exact: true }),
  ).toBeVisible();
}
test("owner invites an account, activation signs into the same dashboard, and deactivation revokes access", async ({
  page,
  browser,
}) => {
  await signIn(page);
  const section = page.getByRole("region", {
    name: "Dashboard accounts",
    exact: true,
  });
  const email = `qa-account-${test.info().project.name}@example.test`;
  await section
    .getByLabel("Account name", { exact: true })
    .fill("QA-Sales teammate");
  await section.getByLabel("Account email", { exact: true }).fill(email);
  await section
    .getByRole("combobox", { name: "Account role", exact: true })
    .selectOption("admin");
  await section
    .getByRole("button", { name: "Invite account", exact: true })
    .click();
  await expect(
    section.getByRole("textbox", { name: "Setup link", exact: true }),
  ).toBeVisible();
  const url = await section
    .getByRole("textbox", { name: "Setup link", exact: true })
    .inputValue();
  await expect(section).toContainText("Email delivery is not configured");
  const row = section.getByRole("article", {
    name: `${email} account`,
    exact: true,
  });
  await expect(row).toContainText("Invited");
  const recipient = await browser.newContext({
    baseURL: "http://localhost:3110",
  });
  const guest = await recipient.newPage();
  try {
    const anonymous = await guest.request.get("/api/admin/users");
    expect(anonymous.status()).toBe(401);
    const forbidden = await page.request.post("/api/admin/users", {
      headers: { Origin: "https://untrusted.example" },
      data: {
        name: "QA-Untrusted",
        email: "qa-untrusted@example.test",
        role: "owner",
      },
    });
    expect(forbidden.status()).toBe(403);
    await guest.goto(url);
    await expect(
      guest.getByLabel("New password", { exact: true }),
    ).toBeVisible();
    expect(new URL(guest.url()).hash).toBe("");
    await guest
      .getByLabel("New password", { exact: true })
      .fill("QA-teammate-password");
    await guest
      .getByLabel("Confirm password", { exact: true })
      .fill("QA-teammate-password");
    await guest
      .getByRole("button", { name: "Save password", exact: true })
      .click();
    await expect(
      guest.getByRole("status").filter({ hasText: "Password saved" }),
    ).toBeVisible();
    await guest
      .getByRole("link", { name: "Back to sign in", exact: true })
      .click();
    await guest.getByLabel("Admin email", { exact: true }).fill(email);
    await guest
      .getByLabel("Password", { exact: true })
      .fill("QA-teammate-password");
    await guest
      .getByRole("button", { name: "Sign in to Dashboard", exact: true })
      .click();
    await expect(guest).toHaveURL(/\/admin\/dashboard/);
    await guest.getByRole("link", { name: "Settings", exact: true }).click();
    const guestSection = guest.getByRole("region", {
      name: "Dashboard accounts",
      exact: true,
    });
    await expect(guestSection).toContainText("Only a workspace owner");
    await expect(
      guestSection.getByRole("button", { name: "Invite account", exact: true }),
    ).toHaveCount(0);
    const escalation = await guest.request.post("/api/admin/users", {
      headers: { Origin: "http://localhost:3110" },
      data: {
        name: "QA-Unauthorized",
        email: `qa-escalate-${test.info().project.name}@example.test`,
        role: "owner",
      },
    });
    expect(escalation.status()).toBe(403);
    await page.reload();
    await expect(row).toContainText("Active");
    await page
      .getByRole("textbox", { name: "Setup link", exact: true })
      .count()
      .then((count) => expect(count).toBe(0));
    await page.screenshot({
      path: test.info().outputPath("bizgenix-dashboard-accounts.png"),
      fullPage: true,
    });
    const audit = await new AxeBuilder({ page }).analyze();
    expect(
      audit.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious",
      ),
    ).toEqual([]);
    await row.getByRole("button", { name: "Deactivate", exact: true }).click();
    await row
      .getByRole("button", { name: "Confirm deactivate", exact: true })
      .click();
    await expect(row).toContainText("Inactive");
    expect((await guest.request.get("/api/admin/auth/me")).status()).toBe(401);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await recipient.close();
  }
});
test("forgot-password form handles missing email configuration and invalid reset links clearly", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await page
    .getByRole("button", { name: "Forgot password?", exact: true })
    .click();
  await page
    .getByLabel("Recovery email", { exact: true })
    .fill("admin@example.test");
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Password-reset email is not configured" }),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("bizgenix-forgot-password.png"),
  });
  const audit = await new AxeBuilder({ page }).analyze();
  expect(
    audit.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await page.goto("/admin/reset-password#token=" + "a".repeat(64));
  await page
    .getByLabel("New password", { exact: true })
    .fill("QA-password-new-one");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("QA-password-different");
  await page
    .getByRole("button", { name: "Save password", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Passwords do not match" }),
  ).toBeVisible();
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("QA-password-new-one");
  await page
    .getByRole("button", { name: "Save password", exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "invalid, expired, or already used" }),
  ).toBeVisible();
});
