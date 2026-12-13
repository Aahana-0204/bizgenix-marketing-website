import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

function nextWorkday(offset = 1) {
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  while ([0, 6].includes(date.getUTCDay()))
    date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
function dateLabel(day: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${day}T12:00:00Z`));
}
async function setup(page: Page) {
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
  const hosts = (await (await page.request.get("/api/admin/hosts")).json())
    .hosts as { _id: string; name: string; isActive: boolean }[];
  const team = hosts.filter((host) =>
    ["Khushi", "Pranesh"].includes(host.name),
  );
  let taken = false,
    availabilityCalls = 0;
  await page.route("**/api/admin/availability?**", async (route) => {
    availabilityCalls++;
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("meetingId")).toBe("browser-meeting");
    const day = query.get("from")!;
    const slots = [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())
      ? []
      : team
          .filter(
            (host) => !query.get("hostId") || host._id === query.get("hostId"),
          )
          .flatMap((host) =>
            ["10:30", "11:30"].map((time) => ({
              hostId: host._id,
              hostName: host.name,
              startUtc: new Date(`${day}T${time}:00+05:30`).toISOString(),
              endUtc: new Date(
                Date.parse(`${day}T${time}:00+05:30`) + 1800000,
              ).toISOString(),
            })),
          )
          .filter(
            (slot) =>
              !(
                taken &&
                slot.hostName === "Khushi" &&
                slot.startUtc.includes("T05:00:")
              ),
          );
    await route.fulfill({ json: { slots, issues: [] } });
  });
  await page.goto("/admin/meetings?meeting=browser-meeting");
  await page
    .getByRole("button", { name: "Change host or reschedule", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Reschedule meeting",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("button", { name: dateLabel(nextWorkday()), exact: true })
    .click();
  await expect(
    dialog.getByRole("region", { name: "Khushi available times", exact: true }),
  ).toBeVisible();
  return {
    dialog,
    team,
    markTaken: () => {
      taken = true;
    },
    calls: () => availabilityCalls,
  };
}

test("reschedule calendar shows host groups and PATCHes the same meeting", async ({
  page,
}) => {
  const { dialog, team } = await setup(page);
  const confirm = dialog.getByRole("button", {
    name: "Confirm reschedule",
    exact: true,
  });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("button", { name: /10:30.*IST with Khushi/ }).click();
  await expect(confirm).toBeEnabled();
  await dialog
    .getByRole("combobox", { name: "Host", exact: true })
    .selectOption(team.find((host) => host.name === "Pranesh")!._id);
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("button", { name: /11:30.*IST with Pranesh/ }).click();
  await expect(dialog.locator(".admin-reschedule-summary")).toContainText(
    "Pranesh",
  );
  await expect(confirm).toBeInViewport({ ratio: 1 });
  const a11y = await new AxeBuilder({ page }).analyze();
  expect(
    a11y.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("bizgenix-reschedule.png"),
    scale: "css",
  });
  let payload: Record<string, unknown> | undefined;
  await page.route("**/api/admin/meetings/browser-meeting", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    payload = route.request().postDataJSON();
    await route.fulfill({
      json: { _id: "browser-meeting", status: "confirmed" },
    });
  });
  await confirm.click();
  await expect(dialog).not.toBeVisible();
  expect(payload).toMatchObject({
    hostId: team.find((host) => host.name === "Pranesh")!._id,
    startUtc: new Date(`${nextWorkday()}T11:30:00+05:30`).toISOString(),
    notes: "Browser fixture notes",
  });
});

test("slot-taken clears the stale selection and refreshes live availability", async ({
  page,
}) => {
  const { dialog, markTaken, calls } = await setup(page);
  await dialog.getByRole("button", { name: /10:30.*IST with Khushi/ }).click();
  const previousCalls = calls();
  await page.route("**/api/admin/meetings/browser-meeting", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    markTaken();
    await route.fulfill({
      status: 409,
      json: {
        error: "That slot was just taken. Pick another time.",
        code: "SLOT_TAKEN",
      },
    });
  });
  await dialog
    .getByRole("button", { name: "Confirm reschedule", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("SLOT_TAKEN");
  await expect.poll(calls).toBeGreaterThan(previousCalls);
  await expect(
    dialog.getByRole("button", { name: /10:30.*IST with Khushi/ }),
  ).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Confirm reschedule", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: /11:30.*IST with Pranesh/ }).click();
  await expect(
    dialog.getByRole("button", { name: "Confirm reschedule", exact: true }),
  ).toBeEnabled();
});

test("date changes clear a selected time and Escape returns to the meeting drawer", async ({
  page,
}) => {
  const { dialog } = await setup(page);
  await dialog.getByRole("button", { name: /10:30.*IST with Khushi/ }).click();
  const next = new Date(`${nextWorkday()}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  while ([0, 6].includes(next.getUTCDay()))
    next.setUTCDate(next.getUTCDate() + 1);
  const anotherDay = next.toISOString().slice(0, 10);
  await dialog.getByLabel(/Date.*IST/).fill(anotherDay);
  await expect(
    dialog.getByRole("button", { name: "Confirm reschedule", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "Example Company", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Change host or reschedule",
      exact: true,
    }),
  ).toBeFocused();
});
