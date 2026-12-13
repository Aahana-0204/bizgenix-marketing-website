import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("renders the light login design without preset credentials or horizontal overflow", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await expect(
    page.getByRole("heading", { name: "Sign in to Bizgenix" }),
  ).toBeVisible();
  await expect(page.getByLabel("Admin email", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await expect(page.locator(".admin-login")).toHaveCSS(
    "background-color",
    "rgb(246, 249, 247)",
  );
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("login.png"),
    fullPage: true,
  });
  const audit = await new AxeBuilder({ page }).analyze();
  expect(
    audit.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
});

test("validates empty fields locally and displays a real rejected login", async ({
  page,
}) => {
  let attempts = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/admin/auth/login")) attempts++;
  });
  await page.goto("/admin/login");
  await page
    .getByRole("button", { name: "Sign in to Dashboard", exact: true })
    .click();
  const email = page.getByLabel("Admin email", { exact: true });
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toBeFocused();
  await expect(
    page.getByText("Enter your password.", { exact: true }),
  ).toBeVisible();
  expect(attempts).toBe(0);
  await email.fill("admin@example.test");
  await page.getByLabel("Password", { exact: true }).fill("QA-wrong-password");
  await page
    .getByRole("button", { name: "Sign in to Dashboard", exact: true })
    .click();
  const error = page
    .getByRole("article", { name: "Sign in to Bizgenix" })
    .getByRole("alert");
  await expect(error).toContainText("Email or password is incorrect.");
  await expect(error).toContainText("Invalid credentials");
  expect(attempts).toBe(1);
  await expect(
    page.getByRole("heading", { name: "Sign in to Bizgenix" }),
  ).toBeVisible();
});

test("toggles password visibility and prevents duplicate login while preserving persistent sessions", async ({
  page,
  context,
}) => {
  await page.goto("/admin/login");
  await page
    .getByLabel("Admin email", { exact: true })
    .fill("admin@example.test");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("browser-test-password");
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("browser-test-password");
  await page
    .getByRole("button", { name: "Hide password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "password");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let attempts = 0;
  await page.route("**/api/admin/auth/login", async (route) => {
    attempts++;
    await gate;
    await route.continue();
  });
  try {
    await page
      .getByRole("button", { name: "Sign in to Dashboard", exact: true })
      .dblclick();
    await expect(
      page.getByRole("button", { name: "Signing in…", exact: true }),
    ).toBeDisabled();
    await expect(password).toBeDisabled();
    await expect(page.getByLabel("Remember me on this device")).toBeDisabled();
    expect(attempts).toBe(1);
  } finally {
    release();
  }
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await page.goto("/admin/login");
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  const cookie = (await context.cookies()).find(
    (item) => item.name === "bizgenix-admin",
  );
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000 + 7 * 3600);
  expect(cookie!.expires).toBeLessThan(Date.now() / 1000 + 8 * 3600 + 60);
  expect((await page.request.get("/api/admin/auth/me")).status()).toBe(200);
  const storage = await page.evaluate(() => Object.values(localStorage));
  expect(storage).not.toContain("browser-test-password");
  expect(storage).not.toContain(cookie!.value);
});

test("provides recovery guidance and supports a browser-session-only cookie", async ({
  page,
  context,
}) => {
  await page.goto("/admin/login");
  const recovery = page.getByRole("button", { name: "Forgot password?" });
  await recovery.click();
  await expect(recovery).not.toBeVisible();
  await expect(page.locator("#admin-login-recovery")).toBeVisible();
  await expect(page.locator("#admin-login-recovery")).toContainText(
    "Enter your admin email",
  );
  await page
    .getByRole("button", { name: "Back to sign in", exact: true })
    .click();
  await page.getByLabel("Remember me on this device").uncheck();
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
  const cookie = (await context.cookies()).find(
    (item) => item.name === "bizgenix-admin",
  );
  expect(cookie?.expires).toBe(-1);
  expect(cookie?.httpOnly).toBe(true);
  const claims = JSON.parse(
    Buffer.from(cookie!.value.split(".")[1], "base64url").toString(),
  );
  expect(claims.exp - claims.iat).toBe(8 * 3600);
});
