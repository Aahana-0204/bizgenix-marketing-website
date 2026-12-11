import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function openCalendar(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  await page.getByRole("button", { name: "Book Free Demo" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Choose a host, date and time" }),
  ).toBeVisible();
}

async function mockAvailability(page: Page) {
  await page.route("**/api/availability?**", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    const date = query.get("date");
    await route.fulfill({
      json: {
        slots: [
          {
            startAt: new Date(`${date}T10:30:00+05:30`).toISOString(),
            presenter: "khushi@bizgenix.ai",
          },
          {
            startAt: new Date(`${date}T11:00:00+05:30`).toISOString(),
            presenter: "pranesh@bizgenix.ai",
          },
        ],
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
  await page.route("**/api/bookings/hold", (route) =>
    route.fulfill({
      json: {
        expiresInMs: 300_000,
        released: true,
      },
    }),
  );
}

async function fillDetails(page: Page) {
  await page.getByLabel("Company name").fill("Calendar UI Test");
  await page.getByLabel("Full name").fill("Test Guest");
  await page.getByLabel("Work email").fill("calendar-ui@example.test");
  await page.getByLabel("Mobile (+91)", { exact: false }).fill("9876543210");
  await page.getByRole("checkbox").check();
}

async function selectFirstSlot(page: Page) {
  await page
    .getByRole("group", { name: "Time slots" })
    .getByRole("button", { name: /\bavailable$/i })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Your details" }),
  ).toBeVisible();
}

test("guests choose a host and time first, then confirm their selected demo topic", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-08T07:30:00Z"));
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
          meetingUrl: "https://meet.google.com/abc-defg-hij",
        },
      });
  });

  await openCalendar(page);
  await expect(page.getByLabel("Work email")).toHaveCount(0);
  await page.getByText("Khushi", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /Khushi/ })).toBeChecked();
  await expect(
    page.getByRole("heading", { name: "Times with Khushi" }),
  ).toBeVisible();
  const times = page
    .getByRole("group", { name: "Time slots" })
    .getByRole("button");
  await expect(times).toHaveCount(13);
  await expect(times.getByText(/^(1:30 pm|2:00 pm) –/i)).toHaveCount(0);
  await expect(times.first()).toHaveAccessibleName(/10:30 am – 11:00 am/i);
  await expect(times.last()).toHaveAccessibleName(/5:30 pm – 6:00 pm/i);
  await expect(
    page.getByRole("button", { name: /10:30 am – 11:00 am/i }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: /11:00 am – 11:30 am/i }),
  ).toBeDisabled();
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);

  await selectFirstSlot(page);
  await fillDetails(page);
  await page.getByRole("combobox", { name: "Demo topic" }).click();
  await page.getByRole("option", { name: "AI Voice Assistant" }).click();
  const leadRequest = page.waitForRequest("**/api/leads");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  expect((await leadRequest).postDataJSON()).toMatchObject({
    interested_in: "AI Voice Assistant",
    work_email: "calendar-ui@example.test",
  });
  await expect(page.getByText(/just taken/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Choose a date" }),
  ).toBeVisible();

  await page.getByText("Pranesh", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /Pranesh/ })).toBeChecked();
  await expect(
    page.getByRole("heading", { name: "Times with Pranesh" }),
  ).toBeVisible();
  const dateRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname === "/api/availability" &&
      url.searchParams.get("date") === "2026-12-09"
    );
  });
  await page
    .getByRole("button", { name: /Wednesday.*9 December.*2026/i })
    .click();
  await dateRequest;
  await expect(
    page.getByRole("button", { name: /11:00 am – 11:30 am/i }),
  ).toBeEnabled();
  await selectFirstSlot(page);
  await expect(
    page.getByRole("combobox", { name: "Demo topic" }),
  ).toContainText("AI Voice Assistant");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(
    page.getByRole("heading", { name: "You’re booked." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Meeting link" }),
  ).toHaveAttribute("href", "https://meet.google.com/abc-defg-hij");
  await expect(
    page.getByText(
      /check your email for the Google Calendar invitation and Meet link/i,
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Your meeting with Pranesh", { exact: false }),
  ).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[0].presenter).toBe("khushi@bizgenix.ai");
  expect(requests[1].presenter).toBe("pranesh@bizgenix.ai");
  expect(requests[1].startAt).toBe("2026-12-09T05:30:00.000Z");
});

test("opens a host with available times and marks an unreachable host unavailable", async ({
  page,
}) => {
  await page.route("**/api/availability?**", async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date");
    await route.fulfill({
      json: {
        slots: [
          {
            startAt: new Date(`${date}T14:30:00+05:30`).toISOString(),
            presenter: "pranesh@bizgenix.ai",
          },
        ],
        unavailableHosts: ["khushi@bizgenix.ai"],
      },
    });
  });
  await openCalendar(page);
  await expect(page.getByRole("radio", { name: /Pranesh/ })).toBeChecked();
  await expect(
    page.getByRole("button", { name: /^2:30 pm.* available$/i }),
  ).toBeEnabled();
  await page.getByText("Khushi", { exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Unavailable$/ }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Time slots" })).toHaveCount(0);
});

test("a manual demo confirms the slot and explains how the invitation arrives", async ({
  page,
}) => {
  await mockAvailability(page);
  await page.route("**/api/bookings/hold", (route) =>
    route.fulfill({ json: { expiresInMs: 300_000, provider: "manual" } }),
  );
  await page.route("**/api/bookings", (route) =>
    route.fulfill({
      json: {
        ...route.request().postDataJSON(),
        uid: "manual:demo-test",
        status: "CONFIRMED",
        provider: "manual",
        timezone: "Asia/Kolkata",
      },
    }),
  );
  await openCalendar(page);
  await selectFirstSlot(page);
  await expect(
    page.getByText(/host will send the invitation after you book/i),
  ).toBeVisible();
  await fillDetails(page);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(
    page.getByRole("heading", { name: "You’re booked." }),
  ).toBeVisible();
  await expect(
    page.getByText(/host will send the meeting invitation separately/i),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Meeting link" })).toHaveCount(0);
});

test("the admin calendar reschedules a manual demo using the shared date picker", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-08T04:00:00Z"));
  const booking = {
    uid: "manual:demo-test",
    provider: "manual",
    status: "CONFIRMED",
    startAt: "2026-12-08T06:30:00.000Z",
    endAt: "2026-12-08T07:00:00.000Z",
    updatedAt: "2026-12-08T04:00:00.000Z",
    invitationSent: true,
    canManage: true,
    lead: {
      fullName: "Test Guest",
      companyName: "Test",
      email: "guest@example.test",
    },
  };
  await page.route("**/api/admin/calendar**", (route) => {
    const request = route.request();
    if (request.method() === "PATCH") {
      const data = request.postDataJSON();
      expect(data).toMatchObject({
        action: "reschedule",
        uid: booking.uid,
        updatedAt: booking.updatedAt,
      });
      booking.startAt = data.startAt;
      booking.endAt = "2026-12-09T05:30:00.000Z";
      booking.status = "RESCHEDULED";
      booking.invitationSent = false;
      return route.fulfill({ json: { ok: true } });
    }
    const query = new URL(request.url()).searchParams;
    const date = query.get("date");
    return route.fulfill({
      json: {
        bookings: booking.startAt.startsWith(`${date}T`) ? [booking] : [],
        bookedDates: [booking.startAt.slice(0, 10)],
        slots: [
          {
            startAt: `${date}T05:00:00.000Z`,
            presenter: query.get("presenter"),
          },
        ],
      },
    });
  });
  await page.goto("/admin/calendar");
  await page.getByLabel("Booking admin key").fill("booking-test-key");
  await page.getByRole("button", { name: "Unlock demo calendar" }).click();
  await expect(page.getByText("Test Guest · Test")).toBeVisible();
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  await page
    .getByRole("button", { name: /Wednesday.*9 December.*2026/i })
    .click();
  await page.getByRole("button", { name: /10:30 am – 11:00 am/i }).click();
  await page.getByRole("button", { name: "Confirm reschedule" }).click();
  await expect(page.getByText(/Booking moved/)).toBeVisible();
  await expect(
    page.getByText(/Manual invitation needed.*Rescheduled/),
  ).toBeVisible();
});

test("a stale time cannot advance to the details form", async ({ page }) => {
  await mockAvailability(page);
  await page.route("**/api/bookings/hold", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 409,
          json: {
            error:
              "That time was just taken. Please choose another available slot.",
          },
        })
      : route.fallback(),
  );
  await openCalendar(page);
  await page.getByText("Khushi", { exact: true }).click();
  const slot = page.getByRole("button", { name: /10:30 am – 11:00 am/i });
  await slot.click();
  await expect(page.getByRole("alert")).toContainText("just taken");
  await expect(slot).toHaveCount(0);
  await expect(page.getByLabel("Work email")).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: /^Unavailable$/ }),
  ).toBeVisible();
});

test("an expired time sends visitors back to the schedule with their draft intact", async ({
  page,
}) => {
  await page.clock.install();
  await mockAvailability(page);
  let holds = 0;
  await page.route("**/api/bookings/hold", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          json: {
            expiresInMs: ++holds === 1 ? 60_000 : 300_000,
          },
        })
      : route.fallback(),
  );
  await openCalendar(page);
  await selectFirstSlot(page);
  await page.getByLabel("Work email").fill("draft@example.test");
  await page.clock.fastForward(61_000);
  await expect(
    page.getByRole("button", { name: "Confirm booking" }),
  ).toBeDisabled();
  await expect(page.getByText(/time hold expired/)).toBeVisible();
  const release = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/bookings/hold") &&
      request.method() === "DELETE",
  );
  await page.getByRole("button", { name: "Back to schedule" }).click();
  await release;
  await selectFirstSlot(page);
  await expect(page.getByLabel("Work email")).toHaveValue("draft@example.test");
  const closeRelease = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/bookings/hold") &&
      request.method() === "DELETE",
  );
  await page.getByRole("button", { name: "Close enquiry" }).click();
  await closeRelease;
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

  await openCalendar(page);
  await selectFirstSlot(page);
  await fillDetails(page);
  const submit = page.getByRole("button", { name: "Confirm booking" });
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
  await expect(
    page.getByRole("button", { name: "Back to schedule" }),
  ).toHaveCount(0);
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

for (const { reason, response } of [
  { reason: "all times are booked", response: { json: { slots: [] } } },
  {
    reason: "the availability request fails",
    response: {
      status: 503,
      json: { error: "A host calendar needs to be reconnected." },
    },
  },
]) {
  test(`shows only Unavailable when ${reason} and lets guests choose another date`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date("2026-12-08T07:30:00Z"));
    await mockAvailability(page);
    await page.route("**/api/availability?**", (route) =>
      new URL(route.request().url()).searchParams.get("date") === "2026-12-08"
        ? route.fulfill(response)
        : route.fallback(),
    );

    await openCalendar(page);
    const times = page.getByRole("group", {
      name: "Available appointment times",
    });
    await expect(times.getByRole("status")).toHaveText("Unavailable");
    await expect(times.getByRole("button")).toHaveCount(0);

    await page
      .getByRole("button", { name: /Wednesday.*9 December.*2026/i })
      .click();
    await selectFirstSlot(page);
  });
}
