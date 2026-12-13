import { test, expect, type Page } from "@playwright/test";
async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page
    .getByLabel("Admin email", { exact: true })
    .fill("admin@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/admin/auth/login") &&
        r.request().method() === "POST",
    ),
    page
      .getByRole("button", { name: "Sign in to Dashboard", exact: true })
      .click(),
  ]);
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/admin\/dashboard/, { timeout: 15000 });
}
test("QA analysis failure is immediately visible and offers a rerun without losing the transcript", async ({
  page,
}) => {
  await signIn(page);
  await page.route("**/api/admin/meetings/analyzed-meeting/automation**", (r) =>
    r.fulfill({
      json: {
        _id: "analyzed-meeting",
        status: "transcribed",
        transcript: "QA retained transcript after invalid JSON.",
        analysisStatus: "analysis_failed",
        analysisError: "INVALID_ANALYSIS_JSON: QA invalid response.",
        analyses: [],
        analysisRuns: [
          {
            _id: "QA-failed",
            status: "failed",
            error: "INVALID_ANALYSIS_JSON: QA invalid response.",
            revision: 1,
            promptVersion: 1,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    }),
  );
  await page.goto("/admin/meetings?meeting=analyzed-meeting");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("Analysis failed");
  await expect(dialog.getByRole("alert")).toContainText(
    "INVALID_ANALYSIS_JSON",
  );
  await expect(
    dialog.getByRole("button", { name: "Re-run analysis", exact: true }),
  ).toBeEnabled();
  await dialog.getByText("Transcript", { exact: true }).click();
  await expect(
    dialog.getByText("QA retained transcript after invalid JSON.", {
      exact: true,
    }),
  ).toBeVisible();
});
test("QA verdict selector filters the actual Mongo-backed list and resets to all verdicts", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/meetings");
  const selector = page.getByRole("combobox", { name: "Verdict", exact: true });
  await expect(selector).toBeVisible();
  await selector.selectOption("interested");
  await expect(
    page.getByRole("row").filter({ hasText: "Analyzed Test Lead" }),
  ).toContainText("85/100");
  await expect(page.getByText(/1 meetings · Page 1/)).toBeVisible();
  await selector.selectOption("not_interested");
  await expect(
    page.getByText("No meetings match these filters.", { exact: true }),
  ).toBeVisible();
  await selector.selectOption("");
  await expect(
    page.getByRole("row").filter({ hasText: "Analyzed Test Lead" }),
  ).toBeVisible();
});
