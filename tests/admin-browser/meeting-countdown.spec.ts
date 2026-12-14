import { test, expect } from "@playwright/test";

test("meetings list is latest scheduled first and unlocks Join now", async ({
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
  const response = await page.request.get("/api/admin/meetings?page=1");
  expect(response.status()).toBe(200);
  const { meetings } = await response.json();
  const starts = meetings.map((meeting: { startUtc: string }) =>
    Date.parse(meeting.startUtc),
  );
  expect(starts).toEqual([...starts].sort((a, b) => b - a));
  const now = new Date();
  await page.clock.install({ time: new Date(now.getTime() - 10000) });
  await page.clock.pauseAt(now);
  await page.goto("/admin/meetings");
  await page.clock.runFor(1000);
  const firstRow = page.locator(".admin-meetings-table tbody tr").first();
  await expect(firstRow).toContainText(meetings[0].lead.companyName);
  await expect(
    page.getByRole("columnheader", { name: /Date & time/ }),
  ).toHaveAttribute("aria-sort", "descending");
  const countdown = firstRow.getByRole("timer");
  await expect(countdown).toContainText("Starts in");
  await expect(firstRow.getByRole("link", { name: /^Join now/ })).toHaveCount(
    0,
  );
  await page.clock.fastForward(starts[0] - now.getTime() + 1000);
  await expect(countdown).toHaveCount(0);
  const join = firstRow.getByRole("link", { name: /^Join now/ });
  await expect(join).toBeVisible();
  await expect(join).toHaveAttribute("href", meetings[0].meetLink);
  await expect(join).toHaveAttribute("rel", "noopener noreferrer");
  await page.clock.fastForward(Date.parse(meetings[0].endUtc) - starts[0]);
  await expect(join).toHaveCount(0);
  await expect(
    firstRow.getByRole("status", { name: /^Meeting over/ }),
  ).toHaveText("Meeting over");
  await page.screenshot({
    path: test.info().outputPath("meetings-join-now.png"),
    fullPage: true,
  });
});

test("countdown unlocks Join Meet at start time without refreshing", async ({
  page,
}) => {
  const now = new Date();
  await page.clock.install({ time: new Date(now.getTime() - 10000) });
  await page.clock.pauseAt(now);
  await page.route("**/api/admin/dashboard?*", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    const meeting = data.upcoming[0];
    data.upcoming = [
      {
        ...meeting,
        startUtc: new Date(now.getTime() + 90000).toISOString(),
        endUtc: new Date(now.getTime() + 1890000).toISOString(),
      },
      {
        ...meeting,
        _id: "QA-later-countdown",
        companyName: "QA-Later",
        startUtc: new Date(now.getTime() + 90061000).toISOString(),
        endUtc: new Date(now.getTime() + 91861000).toISOString(),
      },
      {
        ...meeting,
        _id: "QA-missing-link",
        companyName: "QA-Missing link",
        meetLink: null,
      },
      {
        ...meeting,
        _id: "QA-finished-early",
        companyName: "QA-Finished early",
        startUtc: new Date(now.getTime() - 30000).toISOString(),
        endUtc: new Date(now.getTime() + 1800000).toISOString(),
        status: "completed",
      },
    ];
    await route.fulfill({ response, json: data });
  });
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
  const countdown = page.getByRole("timer", {
    name: "Time until meeting for Example Company",
    exact: true,
  });
  const join = page.getByRole("link", {
    name: "Join Meet for Example Company",
    exact: true,
  });
  await expect(countdown).toHaveText("Starts in 00:01:30");
  await expect(join).toHaveCount(0);
  await expect(
    page.getByRole("timer", {
      name: "Time until meeting for QA-Later",
      exact: true,
    }),
  ).toHaveText("Starts in 1d 01:01:01");
  await expect(page.getByText("Link pending", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("status", {
      name: "Meeting over for QA-Finished early",
      exact: true,
    }),
  ).toHaveText("Meeting over");
  await expect(
    page.getByRole("link", {
      name: "Join Meet for QA-Finished early",
      exact: true,
    }),
  ).toHaveCount(0);
  await page.clock.fastForward(1000);
  await expect(countdown).toHaveText("Starts in 00:01:29");
  await page.clock.fastForward(89000);
  await expect(countdown).toHaveCount(0);
  await expect(join).toBeVisible();
  await expect(join).toHaveAttribute("href", "https://meet.google.com/test");
  await expect(join).toHaveAttribute("rel", "noopener noreferrer");
  await expect(join).toHaveAttribute("target", "_blank");
  await page.reload();
  await expect(join).toBeVisible();
  await page.clock.fastForward(1800000);
  await expect(join).toHaveCount(0);
  await expect(
    page.getByRole("status", {
      name: "Meeting over for Example Company",
      exact: true,
    }),
  ).toHaveText("Meeting over");
  await page.reload();
  await expect(
    page.getByRole("status", {
      name: "Meeting over for Example Company",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});
