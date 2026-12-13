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

test("meeting drawer uses real details, searchable transcript, timeline and score", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  await page.goto("/admin/meetings");
  const trigger = page
    .getByRole("row")
    .filter({ hasText: "Analyzed Test Lead" })
    .getByRole("button", { name: "View details" });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", {
      name: "Analyzed Example Company",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("region", { name: "Meeting details", exact: true }),
  ).toContainText("analyzed@example.test");
  await expect(
    dialog.getByRole("region", { name: "Meeting timeline", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("img", { name: "Score 85 out of 100", exact: true }),
  ).toBeAttached();
  await dialog
    .getByRole("button", { name: "Copy Google Meet link", exact: true })
    .click();
  await expect(
    dialog.getByRole("status").filter({ hasText: "Meet link copied." }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "https://meet.google.com/xyz-test-abc",
  );
  await dialog.getByText("Transcript", { exact: true }).click();
  const search = dialog.getByRole("searchbox", {
    name: "Search transcript",
    exact: true,
  });
  await search.fill("budget");
  await expect(
    dialog.getByLabel("Transcript content", { exact: true }),
  ).toContainText("We have budget");
  await search.fill("QA-no-speech-match-728c");
  await expect(
    dialog
      .getByRole("status")
      .filter({ hasText: "No transcript lines match your search." }),
  ).toBeVisible();
  await search.fill("");
  await expect(
    dialog.getByLabel("Transcript content", { exact: true }),
  ).toContainText("[00:01:00] Buyer:");
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(
    accessibility.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  if (test.info().project.name === "desktop")
    await page.setViewportSize({ width: 1440, height: 1500 });
  await dialog.evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.screenshot({
    path: test.info().outputPath("bizgenix-meeting-drawer.png"),
    scale: "css",
  });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("confirmed meeting header actions retain editing and explicit confirmations", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/meetings?meeting=browser-meeting");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Example Company", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Edit notes", exact: true }).click();
  await expect(
    dialog.getByRole("textbox", { name: "Notes", exact: true }),
  ).toBeFocused();
  await expect(
    dialog.getByRole("textbox", { name: "Notes", exact: true }),
  ).toHaveValue("Browser fixture notes");
  await dialog
    .getByRole("button", { name: "Cancel meeting", exact: true })
    .click();
  await expect(
    dialog.getByText("Cancel this meeting and notify attendees?", {
      exact: true,
    }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Keep meeting", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Delete meeting", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Confirm delete", exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Keep meeting", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Change host or reschedule", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText(
    "CALENDAR_NOT_CONNECTED",
  );
  await dialog
    .getByRole("button", { name: "Cancel reschedule", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeEnabled();
});
