import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { splitPrompt } from "../../src/shared/prompt-editor";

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
  await page.getByRole("link", { name: "Prompts", exact: true }).click();
}

test("prompt workspace saves weighted criteria and restores history as a new version", async ({
  page,
}) => {
  await signIn(page);
  if (test.info().project.name === "desktop")
    await page.setViewportSize({ width: 1440, height: 1100 });
  const before = await (await page.request.get("/api/admin/prompts")).json();
  const editor = page.getByRole("textbox", {
    name: "System prompt",
    exact: true,
  });
  await expect(editor).not.toBeDisabled();
  await editor.fill(
    `QA-${test.info().project.name}: Judge the stored conversation only from explicit purchase evidence. Return the required verdict, score, reasons, summary and nextStep.`,
  );
  const existingRows = await page
    .getByRole("button", { name: /Remove parameter/ })
    .count();
  for (let i = existingRows; i > 0; i--)
    await page
      .getByRole("button", { name: "Remove parameter 1", exact: true })
      .click();
  const publish = page.getByRole("button", {
    name: "Publish new version",
    exact: true,
  });
  await page
    .getByRole("button", { name: "Add parameter", exact: true })
    .click();
  await expect(publish).toBeDisabled();
  for (const [index, name, description, weight] of [
    [1, "Budget", "QA approved annual spend", "60"],
    [2, "Urgency", "QA launch deadline", "40"],
  ] as const) {
    if (index > 1)
      await page
        .getByRole("button", { name: "Add parameter", exact: true })
        .click();
    await page
      .getByRole("textbox", { name: `Parameter ${index} name`, exact: true })
      .fill(name);
    await page
      .getByRole("textbox", {
        name: `Parameter ${index} description`,
        exact: true,
      })
      .fill(description);
    await page
      .getByRole("spinbutton", {
        name: `Parameter ${index} weight`,
        exact: true,
      })
      .fill(weight);
  }
  await expect(
    page.getByRole("button", { name: "Test on transcript", exact: true }),
  ).toBeDisabled();
  await expect(publish).toBeEnabled();
  const pending = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/admin/prompts") &&
      response.request().method() === "POST",
  );
  await publish.click();
  const response = await pending;
  expect(response.status()).toBe(201);
  const saved = await response.json();
  const posted = response.request().postDataJSON();
  expect(posted.text).toContain('"name": "Budget"');
  expect(posted.text).toContain('"weight": 60');
  expect(posted.text).toContain("QA launch deadline");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: `Version ${saved.version} is active` }),
  ).toBeVisible();
  const after = await (await page.request.get("/api/admin/prompts")).json();
  expect(after.total).toBe(before.total + 1);
  expect(after.active.text).toBe(posted.text);
  expect(
    after.prompts.find(
      (prompt: { _id: string }) => prompt._id === before.active._id,
    ).text,
  ).toBe(before.active.text);
  const audit = await new AxeBuilder({ page }).analyze();
  expect(
    audit.violations.filter(
      (entry) => entry.impact === "critical" || entry.impact === "serious",
    ),
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("bizgenix-prompts.png"),
    fullPage: test.info().project.name === "desktop",
    scale: "css",
  });
  const older = page.getByRole("listitem").filter({
    has: page.getByText(`Version ${before.active.version}`, { exact: true }),
  });
  await older.getByRole("button", { name: "View", exact: true }).click();
  await expect(page.getByRole("dialog").locator("pre")).toHaveText(
    before.active.text,
  );
  await page.keyboard.press("Escape");
  await older
    .getByRole("button", { name: "Use as draft", exact: true })
    .click();
  await expect(editor).toHaveValue(splitPrompt(before.active.text).text);
  expect(
    (await (await page.request.get("/api/admin/prompts")).json()).active._id,
  ).toBe(saved._id);
  await publish.click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: `Version ${saved.version + 1} is active` }),
  ).toBeVisible();
  const restored = await (await page.request.get("/api/admin/prompts")).json();
  expect(restored.active._id).not.toBe(before.active._id);
  expect(restored.active.text).toBe(before.active.text);
});

test("test-on-transcript queues the current published prompt and keeps older analyses", async ({
  page,
}) => {
  await signIn(page);
  const active = (await (await page.request.get("/api/admin/prompts")).json())
    .active;
  await page
    .getByRole("button", { name: "Test on transcript", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Test on transcript",
    exact: true,
  });
  const select = dialog.getByRole("combobox", {
    name: "Meeting transcript",
    exact: true,
  });
  await expect(select).not.toBeDisabled();
  await select.selectOption("analyzed-meeting");
  const pending = page.waitForResponse(
    (response) =>
      response
        .url()
        .endsWith("/api/admin/meetings/analyzed-meeting/analysis") &&
      response.request().method() === "POST",
  );
  await dialog
    .getByRole("button", { name: "Run test analysis", exact: true })
    .click();
  const response = await pending;
  expect(response.status()).toBe(202);
  const queued = await response.json();
  expect(queued.promptVersion).toBe(active.version);
  await expect(
    dialog.getByRole("status").filter({
      hasText: `Analysis queued with active prompt version ${queued.promptVersion}`,
    }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Run test analysis", exact: true }),
  ).toBeDisabled();
  const automation = await (
    await page.request.get("/api/admin/meetings/analyzed-meeting/automation")
  ).json();
  expect(
    automation.analysisRuns.some(
      (run: { _id: string; promptVersion: number }) =>
        run._id === queued.runId && run.promptVersion === active.version,
    ),
  ).toBe(true);
  expect(automation.analyses.length).toBeGreaterThan(0);
  await expect(
    dialog.getByRole("link", { name: "View analysis in meeting", exact: true }),
  ).toHaveAttribute("href", "/admin/meetings?meeting=analyzed-meeting");
  await page.screenshot({
    path: test.info().outputPath("bizgenix-prompt-test.png"),
    scale: "css",
  });
});
