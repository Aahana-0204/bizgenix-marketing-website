import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function openBooking(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  await page.getByRole("button", { name: "Book Free Demo" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Your contact details" }),
  ).toBeVisible();
}

async function continueToCalendar(page: Page) {
  await page.getByRole("button", { name: "Continue to choose a time" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose an open time." }),
  ).toBeVisible();
  await expect(
    page.getByText("Details saved. Now choose a time."),
  ).toBeVisible();
}

/** Every date from the request's `from` to `to`, as YYYY-MM-DD. */
function requestedDates(url: string) {
  const params = new URL(url).searchParams;
  const to = params.get("to")!;
  const dates: string[] = [];
  for (
    let day = new Date(`${params.get("from")}T12:00:00Z`);
    day.toISOString().slice(0, 10) <= to;
    day.setUTCDate(day.getUTCDate() + 1)
  )
    dates.push(day.toISOString().slice(0, 10));
  return dates;
}
const isWeekend = (date: string) =>
  [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());

/** Weekday slots for each requested date, like the live sales calendar. */
async function mockAvailability(page: Page) {
  await page.route("**/api/availability?**", async (route) => {
    const dates = requestedDates(route.request().url()).filter(
      (date) => !isWeekend(date),
    );
    await route.fulfill({
      json: {
        slots: dates.flatMap((date) => [
          {
            startAt: new Date(`${date}T10:30:00+05:30`).toISOString(),
            presenter: "khushi@bizgenix.ai",
          },
          {
            startAt: new Date(`${date}T11:00:00+05:30`).toISOString(),
            presenter: "pranesh@bizgenix.ai",
          },
        ]),
        timezone: "Asia/Kolkata",
      },
    });
  });
  await page.route("**/api/leads", (route) =>
    route.fulfill({
      json: {
        leadId: "test-lead",
        statusToken: "test-token",
        eventId: "lead:test-lead",
        preview: false,
      },
    }),
  );
}

async function fillDetails(page: Page) {
  await page.getByLabel("Company name").fill("Calendar UI Test");
  await page.getByLabel("Full name").fill("Test Guest");
  await page.getByLabel("Work email").fill("calendar-ui@example.test");
  await page.getByLabel("Mobile (+91)", { exact: false }).fill("9876543210");
  const submit = page.locator(".form-submit");
  const contact = page.getByRole("checkbox", {
    name: /I agree to be contacted/,
  });
  const paidSoftware = page.getByRole("checkbox", {
    name: "I understand the demo is free, but GetCRM is a paid software.",
  });
  await expect(submit).toBeDisabled();
  await contact.check();
  await expect(submit).toBeDisabled();
  await contact.uncheck();
  await paidSoftware.check();
  await expect(submit).toBeDisabled();
  await contact.check();
  await expect(submit).toBeEnabled();
  await paidSoftware.uncheck();
  await expect(submit).toBeDisabled();
  await paidSoftware.check();
}

test("guests enter details before choosing a host slot and retry a taken slot", async ({
  page,
}) => {
  // Covers details, calendar, an accessibility audit and a retry in one run.
  test.slow();
  await mockAvailability(page);
  const requests: { startAt: string; presenter: string }[] = [];
  await page.route("**/api/bookings", async (route) => {
    const data = route.request().postDataJSON();
    requests.push(data);
    if (requests.length === 1)
      await route.fulfill({
        status: 409,
        json: {
          error:
            "That time was just taken. Please choose another available slot.",
        },
      });
    else
      await route.fulfill({
        json: {
          status: "CONFIRMED",
          uid: "google:mock-confirmed",
          startAt: data.startAt,
          timezone: "Asia/Kolkata",
        },
      });
  });

  await openBooking(page);
  await expect(page.getByRole("region", { name: "Choose a date" })).toHaveCount(
    0,
  );
  await fillDetails(page);
  await continueToCalendar(page);
  await expect(
    page.getByRole("button", { name: /10:30 am with Engineer 1/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /11:00 am with Engineer 2/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Engineer 1", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Engineer 2", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).not.toContainText(
    "khushi@bizgenix.ai",
  );
  await page.getByRole("button", { name: /10:30 am with Engineer 1/i }).click();
  await expect(
    page.getByRole("button", { name: /10:30 am with Engineer 1/i }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({
    path: test.info().outputPath("engineer-booking-picker.png"),
    fullPage: true,
  });
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);

  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(page.getByRole("alert")).toContainText("just taken");
  await expect(
    page.getByRole("region", { name: "Choose a date" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /10:30 am with Engineer 1 — Booked/i }),
  ).toBeDisabled();

  await page.getByRole("button", { name: /11:00 am with Engineer 2/i }).click();
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(
    page.getByRole("heading", { name: "You’re booked." }),
  ).toBeVisible();
  await expect(
    page.getByText("Your meeting with Engineer 2", { exact: false }),
  ).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[0].presenter).toBe("khushi@bizgenix.ai");
  expect(requests[1].presenter).toBe("pranesh@bizgenix.ai");
});

test("only days with a free slot can be chosen and the first one opens", async ({
  page,
}) => {
  // Pin "today" to mid-month: on the last day of a month the first request
  // would cover only that one day.
  await page.clock.setFixedTime(new Date("2027-01-13T12:00:00+05:30"));
  let fullyBooked = "";
  const requests: string[] = [];
  await page.route("**/api/availability?**", async (route) => {
    requests.push(route.request().url());
    const weekdays = requestedDates(route.request().url()).filter(
      (date) => !isWeekend(date),
    );
    // The first open weekday has only a booked slot left.
    fullyBooked ||= weekdays[0];
    const slot = (date: string) => ({
      startAt: new Date(`${date}T10:30:00+05:30`).toISOString(),
      presenter: "khushi@bizgenix.ai",
    });
    await route.fulfill({
      json: {
        slots: weekdays.filter((date) => date !== fullyBooked).map(slot),
        bookedSlots: weekdays.filter((date) => date === fullyBooked).map(slot),
        timezone: "Asia/Kolkata",
      },
    });
  });
  await page.route("**/api/leads", (route) =>
    route.fulfill({
      json: {
        leadId: "test-lead",
        statusToken: "test-token",
        eventId: "lead:test-lead",
        preview: false,
      },
    }),
  );
  await openBooking(page);
  await fillDetails(page);
  await continueToCalendar(page);
  const days = page.locator(".calendar-day");
  const chosen = page.locator('.calendar-day[aria-pressed="true"]');
  await expect(chosen).toHaveCount(1);
  // One request covers the whole visible month.
  const first = new URL(requests[0]).searchParams;
  expect(first.get("from")).not.toBe(first.get("to"));
  expect(first.get("date")).toBeNull();
  const states = await days.evaluateAll((buttons) =>
    buttons.map((button) => ({
      label: button.getAttribute("aria-label") || "",
      disabled: (button as HTMLButtonElement).disabled,
    })),
  );
  const weekends = states.filter((day) => /^(Saturday|Sunday)/.test(day.label));
  expect(weekends.length).toBeGreaterThan(0);
  expect(weekends.filter((day) => !day.disabled)).toEqual([]);
  const pressedNumber = Number(await chosen.textContent());
  expect(pressedNumber).not.toBe(Number(fullyBooked.slice(-2)));
  const bookedDay = page.getByRole("button", {
    name: new Intl.DateTimeFormat("en-IN", {
      dateStyle: "full",
      timeZone: "UTC",
    }).format(new Date(`${fullyBooked}T12:00:00Z`)),
  });
  if (await bookedDay.count()) await expect(bookedDay).toBeDisabled();
  await expect(
    page.getByRole("button", { name: /10:30 am with Engineer 1/i }),
  ).toBeEnabled();
});

test("the calendar moves to the next month when this month is full", async ({
  page,
}) => {
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  await page.route("**/api/availability?**", async (route) => {
    const dates = requestedDates(route.request().url()).filter(
      (date) => !isWeekend(date) && date.slice(0, 7) !== today.slice(0, 7),
    );
    await route.fulfill({
      json: {
        slots: dates.map((date) => ({
          startAt: new Date(`${date}T10:30:00+05:30`).toISOString(),
          presenter: "khushi@bizgenix.ai",
        })),
        timezone: "Asia/Kolkata",
      },
    });
  });
  await page.route("**/api/leads", (route) =>
    route.fulfill({
      json: {
        leadId: "test-lead",
        statusToken: "test-token",
        eventId: "lead:test-lead",
        preview: false,
      },
    }),
  );
  await openBooking(page);
  await fillDetails(page);
  await continueToCalendar(page);
  await expect(page.locator('.calendar-day[aria-pressed="true"]')).toHaveCount(
    1,
  );
  await expect(
    page.getByRole("button", { name: "Previous month" }),
  ).toBeEnabled();
  const firstOfNextMonth = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  firstOfNextMonth.setUTCMonth(firstOfNextMonth.getUTCMonth() + 1);
  while ([0, 6].includes(firstOfNextMonth.getUTCDay()))
    firstOfNextMonth.setUTCDate(firstOfNextMonth.getUTCDate() + 1);
  await expect(page.locator('.calendar-day[aria-pressed="true"]')).toHaveText(
    String(firstOfNextMonth.getUTCDate()),
  );
});

test("an ambiguous calendar response locks and retries the same host and time", async ({
  page,
}) => {
  await mockAvailability(page);
  let leadRequests = 0;
  await page.route("**/api/leads", (route) => {
    leadRequests++;
    return route.fallback();
  });
  let returnCalendarError!: () => void;
  const firstResponse = new Promise<void>((resolve) => {
    returnCalendarError = resolve;
  });
  const requests: { startAt: string; presenter: string }[] = [];
  await page.route("**/api/bookings", async (route) => {
    const data = route.request().postDataJSON();
    requests.push(data);
    if (requests.length === 1) {
      await firstResponse;
      await route.fulfill({
        status: 503,
        json: { error: "Please retry the same time." },
      });
    } else
      await route.fulfill({
        json: {
          status: "CONFIRMED",
          uid: "google:recovered",
          startAt: data.startAt,
          timezone: "Asia/Kolkata",
        },
      });
  });

  await openBooking(page);
  await fillDetails(page);
  await continueToCalendar(page);
  await page.getByRole("button", { name: /10:30 am with Engineer 1/i }).click();
  const submit = page.getByRole("button", { name: "Book this time" });
  await submit.scrollIntoViewIfNeeded();
  const position = (await submit.boundingBox())!;
  await page.mouse.dblclick(
    position.x + position.width / 2,
    position.y + position.height / 2,
  );
  try {
    await expect.poll(() => requests.length).toBe(1);
    expect(leadRequests).toBe(1);
  } finally {
    returnCalendarError();
  }
  await expect(page.getByRole("alert")).toContainText(
    "Please retry the same time",
  );
  await expect(page.getByRole("button", { name: "Change" })).toBeDisabled();
  await page.getByRole("button", { name: "Check and retry booking" }).click();
  await expect(
    page.getByRole("heading", { name: "You’re booked." }),
  ).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(leadRequests).toBe(1);
  expect(requests[0]).toEqual(requests[1]);
});

test("availability is public but booking still requires a valid booking session", async ({
  request,
}) => {
  const invalidDate = await request.get("/api/availability?date=not-a-date");
  expect(invalidDate.status()).toBe(422);
  const booking = await request.post("/api/bookings", {
    data: {
      leadId: "unknown",
      startAt: "2026-10-26T05:00:00.000Z",
      presenter: "khushi@bizgenix.ai",
    },
    headers: { Origin: "http://localhost:3100" },
  });
  expect(booking.status()).toBe(401);
});

test("unavailable calendars offer retry and keep the saved lead", async ({
  page,
}) => {
  let attempts = 0;
  await page.route("**/api/availability?**", (route) => {
    attempts++;
    return route.fulfill({
      status: 503,
      json: {
        code: "CALENDAR_NOT_CONNECTED",
        error: "Reconnect the sales Google account.",
      },
    });
  });
  let leadRequests = 0;
  await page.route("**/api/leads", (route) => {
    leadRequests++;
    return route.fulfill({
      json: {
        leadId: "test-lead",
        statusToken: "test-token",
        eventId: "lead:test-lead",
        preview: false,
      },
    });
  });
  await openBooking(page);
  await fillDetails(page);
  await continueToCalendar(page);
  expect(leadRequests).toBe(1);
  await expect(
    page.getByText("Reconnect the sales Google account.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Your details are saved, so our team can still call you."),
  ).toBeVisible();
  const before = attempts;
  await page.getByRole("button", { name: "Check availability again" }).click();
  await expect.poll(() => attempts).toBe(before + 1);
  await expect(
    page.getByRole("heading", { name: "You’re booked." }),
  ).toHaveCount(0);
  await expect(page.getByText(/TODO: approved URL/)).toHaveCount(0);
});
