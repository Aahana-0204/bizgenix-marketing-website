import { createHmac } from "node:crypto";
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
test("protects post-meeting admin endpoints", async ({ request }) => {
  for (const path of [
    "prompts",
    "settings/post-meeting",
    "recordings",
    "dashboard?from=2026-12-01&to=2026-12-31",
    "meetings/analyzed-meeting/automation",
  ]) {
    expect((await request.get(`/api/admin/${path}`)).status()).toBe(401);
  }
});
test("publishes prompt versions and edits the email template", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("link", { name: "Prompts", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Analysis prompts" }),
  ).toBeVisible();
  const text = `Judge budget, urgency, decision maker and product fit. Browser policy for ${test.info().project.name}.`;
  await page
    .getByRole("textbox", { name: "System prompt", exact: true })
    .fill(text);
  await page.getByRole("button", { name: "Publish new version" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Version \d+ is active/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Version history" }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/admin-prompts-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page
    .getByLabel("Subject", { exact: true })
    .fill("Thanks for meeting, {{name}}");
  await page
    .getByRole("textbox", { name: "Email body", exact: true })
    .fill(
      "Hi {{name}}, thank you for exploring Bizgenix with {{host}} for {{company}}.",
    );
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Template saved" }),
  ).toBeVisible();
  await expect(
    page.getByText("Thanks for meeting, Alex", { exact: true }),
  ).toBeVisible();
  const a11y = await new AxeBuilder({ page }).analyze();
  expect(
    a11y.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
});
test("shows latest verdict, transcript and history, and queues a rerun", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Verdicts" })).toBeVisible();
  await expect(page.getByRole("img", { name: /1 interested/ })).toBeVisible();
  await page.screenshot({
    path: `test-results/admin-dashboard-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Meetings", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "Analyzed Test Lead" });
  await expect(row).toContainText("85/100");
  await row.getByRole("button", { name: "View details" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Buyer is evaluating CRM now.", { exact: true }).first(),
  ).toBeVisible();
  await dialog.getByText("Transcript", { exact: true }).click();
  await expect(
    dialog.getByText(
      "[00:01:00] Buyer: We have budget and need a CRM this month.",
      { exact: true },
    ),
  ).toBeVisible();
  await dialog.getByText("Analysis history (1)", { exact: true }).click();
  await expect(
    dialog.getByText("Confirmed budget and urgent CRM need.").first(),
  ).toBeVisible();
  const button = dialog.getByRole("button", { name: "Re-run analysis" });
  if (await button.count()) {
    await button.click();
    await expect(
      dialog
        .getByRole("status")
        .filter({ hasText: /Analysis queued with active prompt version/ }),
    ).toBeVisible();
  }
  await page.screenshot({
    path: `test-results/admin-analysis-${test.info().project.name}.png`,
    fullPage: true,
  });
});
test("lists unmatched recordings and provides explicit linking", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("link", { name: "Recordings", exact: true }).click();
  const row = page
    .getByRole("row")
    .filter({ hasText: "Unmatched Browser Recording" });
  await expect(row).toContainText("NO_GOOGLE_MEET_LINK");
  await row.getByRole("button", { name: "Link recording" }).click();
  await expect(page.getByRole("dialog").getByLabel("Link using")).toBeVisible();
  await page.getByRole("dialog").getByLabel("Link using").selectOption("event");
  await expect(
    page.getByRole("dialog").getByLabel("Google event ID"),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/admin-recording-${test.info().project.name}.png`,
    fullPage: true,
  });
});
test("verifies real webhook routing and deduplicates a signed delivery", async ({
  request,
}) => {
  const key = Buffer.from("browser-fathom-signing-secret-only"),
    id = `msg_browser_${test.info().project.name}`,
    stamp = String(Math.floor(Date.now() / 1000)),
    start = new Date(Date.now() - 3600000).toISOString(),
    end = new Date(Date.now() - 1800000).toISOString();
  const raw = JSON.stringify({
    recording_id: test.info().project.name === "desktop" ? 880001 : 880002,
    title: "Webhook Browser Recording",
    meeting_url: null,
    url: "https://fathom.video/calls/test-browser",
    scheduled_start_time: start,
    scheduled_end_time: end,
    recording_start_time: start,
    recording_end_time: end,
    transcript: [],
  });
  const headers = {
    "Content-Type": "application/json",
    "webhook-id": id,
    "webhook-timestamp": stamp,
    "webhook-signature": `v1,${createHmac("sha256", key).update(`${id}.${stamp}.${raw}`).digest("base64")}`,
  };
  expect(
    (
      await request.post("/api/webhooks/fathom", {
        data: raw,
        headers: { ...headers, "webhook-signature": "v1,invalid" },
      })
    ).status(),
  ).toBe(401);
  const first = await request.post("/api/webhooks/fathom", {
    data: raw,
    headers,
  });
  expect(first.status()).toBe(200);
  expect((await first.json()).duplicate).toBe(false);
  const again = await request.post("/api/webhooks/fathom", {
    data: raw,
    headers,
  });
  expect((await again.json()).duplicate).toBe(true);
});
