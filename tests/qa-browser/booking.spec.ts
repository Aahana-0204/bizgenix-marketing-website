/* eslint-disable @typescript-eslint/no-explicit-any -- Records browser JSON requests as QA evidence. */
import { test, expect, type Page } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";
const evidenceDirectory = process.env.QA_EVIDENCE_DIR || "audit/qa-2026-12-12";
mkdirSync(evidenceDirectory, { recursive: true });
async function open(page: Page) {
  await page.goto("/");
  const reject = page.getByRole("button", { name: "Reject", exact: true });
  if (await reject.isVisible()) await reject.click();
  await page.getByRole("button", { name: "Book Free Demo" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Choose an open time." }),
  ).toBeVisible();
}
async function mocks(page: Page) {
  await page.route("**/api/availability?**", (r) => {
    const date = new URL(r.request().url()).searchParams.get("date");
    return r.fulfill({
      json: {
        slots: [
          {
            startAt: new Date(`${date}T10:30:00+05:30`).toISOString(),
            endAt: new Date(`${date}T11:00:00+05:30`).toISOString(),
            presenter: "qa-engineer@example.test",
            hostName: "QA-Dana Engineer",
          },
        ],
        timezone: "Asia/Kolkata",
      },
    });
  });
}
async function details(page: Page) {
  await page
    .getByRole("group", { name: "Available appointment times" })
    .getByRole("button")
    .first()
    .click();
  await page.getByRole("button", { name: /Continue with/ }).click();
  await page.getByLabel("Company name").fill("QA-Company");
  await page.getByLabel("Full name").fill("QA-Guest");
  await page.getByLabel("Work email").fill("qa-browser@example.test");
  await page.getByLabel("Mobile (+91)", { exact: false }).fill("9876543210");
  await page.getByRole("checkbox", { name: /I agree to be contacted/ }).check();
  await page
    .getByRole("checkbox", { name: /I understand the demo is free/ })
    .check();
}
test("QA-18/23/24 confirmation IST, stale-slot UX and double click", async ({
  page,
}) => {
  await mocks(page);
  await page.route("**/api/leads", (r) =>
    r.fulfill({
      json: { leadId: "QA-lead", statusToken: "QA-token", preview: false },
    }),
  );
  let count = 0;
  const requests: any[] = [];
  await page.route("**/api/bookings", async (r) => {
    count++;
    requests.push(r.request().postDataJSON());
    if (count === 1)
      return r.fulfill({
        status: 409,
        json: {
          code: "SLOT_TAKEN",
          error: "That time was just taken. Choose another slot.",
        },
      });
    return r.fulfill({
      json: {
        status: "CONFIRMED",
        uid: "QA-event",
        startAt: requests.at(-1).startAt,
        timezone: "Asia/Kolkata",
        meetingUrl: "https://meet.google.com/qa-test-room",
      },
    });
  });
  await open(page);
  await details(page);
  await page.getByRole("button", { name: /Book with/ }).click();
  await expect(page.getByRole("alert")).toContainText("Choose another slot");
  await expect(
    page.getByRole("region", { name: "Choose a date" }),
  ).toBeVisible();
  // Reload calendar date to obtain a different slot after the rejected selection.
  const available = page.locator(
    ".calendar-day:not([disabled]):not([aria-pressed=true])",
  );
  await available.first().click();
  await page
    .getByRole("group", { name: "Available appointment times" })
    .getByRole("button")
    .first()
    .click();
  await page.getByRole("button", { name: "Book this time" }).dblclick();
  await expect(
    page.getByRole("heading", { name: "You’re booked." }),
  ).toBeVisible();
  expect(count).toBe(2);
  await expect(
    page.getByText("Asia/Kolkata (India Standard Time)", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "You’re booked." }),
  ).toContainText("Your meeting with QA-Dana Engineer is confirmed.");
  await page.screenshot({
    path: `${evidenceDirectory}/confirmation-${test.info().project.name}.png`,
    fullPage: true,
  });
});
test("QA-BUG-NAME popup displays the configured hostName; calendar permits configured weekends", async ({
  page,
}) => {
  await mocks(page);
  await open(page);
  await expect(
    page.getByRole("button", { name: /10:30 am with QA-Dana Engineer/i }),
  ).toBeVisible();
  const buttons = await page.locator(".calendar-day").evaluateAll((els) =>
    els.map((e) => ({
      label: e.getAttribute("aria-label"),
      disabled: (e as HTMLButtonElement).disabled,
    })),
  );
  expect(
    buttons
      .filter((b) => /Saturday|Sunday/.test(b.label || ""))
      .some((b) => !b.disabled),
  ).toBe(true);
  writeFileSync(
    `${evidenceDirectory}/popup-${test.info().project.name}.json`,
    JSON.stringify(
      {
        apiHostName: "QA-Dana Engineer",
        rendered: await page.locator(".calendar-slot").innerText(),
        calendar: buttons,
      },
      null,
      2,
    ),
  );
  await page.screenshot({
    path: `${evidenceDirectory}/popup-${test.info().project.name}.png`,
    fullPage: true,
  });
});
test("QA-27 each backend code displays its distinct message", async ({
  page,
}) => {
  const messages = {
    CALENDAR_NOT_CONNECTED: "Reconnect the sales Google account.",
    GOOGLE_UNAVAILABLE: "Google could not be reached. Retry this operation.",
    RATE_LIMITED: "Google rate limit: rateLimitExceeded",
    CALENDAR_NOT_SHARED: "Calendar not shared or inaccessible: notFound.",
  };
  for (const [code, error] of Object.entries(messages)) {
    await page.route("**/api/availability?**", (r) =>
      r.fulfill({ status: 503, json: { code, error } }),
    );
    await open(page);
    await expect(page.getByText(error, { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.unroute("**/api/availability?**");
  }
});

for (const pending of [false, true]) {
  test(`QA-26 bookingPending=${pending} controls changing the slot after a provider error`, async ({
    page,
  }) => {
    await mocks(page);
    await page.route("**/api/leads", (r) =>
      r.fulfill({
        json: { leadId: "QA-lead", statusToken: "QA-token", preview: false },
      }),
    );
    await page.route("**/api/bookings", (r) =>
      r.fulfill({
        status: 503,
        json: {
          code: "GOOGLE_UNAVAILABLE",
          error: "QA calendar unavailable",
          retryable: true,
          bookingPending: pending,
        },
      }),
    );
    await open(page);
    await details(page);
    await page.getByRole("button", { name: /Book with/ }).click();
    await expect(page.getByRole("alert")).toContainText(
      "QA calendar unavailable",
    );
    const change = page.getByRole("button", { name: "Change", exact: true });
    if (pending) {
      await expect(change).toBeDisabled();
      await expect(
        page.getByRole("button", {
          name: "Check and retry booking",
          exact: true,
        }),
      ).toBeVisible();
    } else {
      await expect(change).toBeEnabled();
      await expect(
        page.getByRole("button", { name: "Book this time", exact: true }),
      ).toBeVisible();
    }
  });
}
test("QA-04 saved weekend host changes remain selectable in the picker", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await page
    .getByLabel("Admin email", { exact: true })
    .fill("qa-admin@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("QA-browser-password");
  await page
    .getByRole("button", { name: "Sign in to Dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/admin\/hosts/);
  const h = (await (await page.request.get("/api/admin/hosts")).json())
    .hosts[0];
  h.availability.workingDays = [0, 6];
  h.availability.maxDaysAhead = 60;
  const updated = await page.request.patch(`/api/admin/hosts/${h._id}`, {
    headers: { Origin: "http://localhost:3112" },
    data: h,
  });
  expect(updated.status()).toBe(200);
  await mocks(page);
  await open(page);
  const weekends = await page.locator(".calendar-day").evaluateAll((els) =>
    els
      .filter((e) => /Saturday|Sunday/.test(e.getAttribute("aria-label") || ""))
      .map((e) => ({
        date: e.getAttribute("aria-label"),
        disabled: (e as HTMLButtonElement).disabled,
      })),
  );
  expect(weekends.some((b) => !b.disabled)).toBe(true);
  writeFileSync(
    `${evidenceDirectory}/settings-picker-${test.info().project.name}.json`,
    JSON.stringify({ savedAvailability: h.availability, weekends }, null, 2),
  );
});
