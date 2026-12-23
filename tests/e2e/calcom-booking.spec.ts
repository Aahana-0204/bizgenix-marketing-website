import { expect, test, type Page } from "@playwright/test";

test.skip(
  process.env.SCHEDULING_PROVIDER !== "calcom",
  "Needs the Cal.com test build",
);

async function setup(page: Page) {
  const leadRequests: unknown[] = [];
  let statusChecks = 0;
  let confirmed = false;
  await page.route("**/api/leads", (route) => {
    leadRequests.push(route.request().postDataJSON());
    return route.continue();
  });
  await page.route("**/api/bookings/calcom/session", (route) => {
    const { presenterId } = route.request().postDataJSON();
    return route.fulfill({ json: { reference: `fixture-${presenterId}` } });
  });
  await page.route("**/api/bookings/status?**", (route) => {
    statusChecks++;
    expect(route.request().headers()["x-cal-booking-reference"]).toBe(
      "fixture-presenter-b",
    );
    expect(new URL(route.request().url()).searchParams.get("uid")).toBe(
      "fixture-booking",
    );
    return route.fulfill({
      json: confirmed
        ? {
            uid: "fixture-booking",
            status: "CONFIRMED",
            conversion: true,
            startAt: "2027-01-08T05:30:00Z",
            timezone: "Asia/Kolkata",
          }
        : { status: "PENDING" },
    });
  });
  await page.route("https://app.cal.com/embed/embed.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
      const queued = window.Cal.ns;
      let failed = false;
      function root(instruction, id) {
        if (instruction !== "init" || root.ns[id]) return;
        const events = {};
        const emit = (event, data) => events[event]?.({detail:{data}});
        root.ns[id] = (command, data) => {
          if (command === "on") events[data.action] = data.callback;
          if (command === "off") delete events[data.action];
          if (command === "inline") {
            if (!failed && location.search.includes("fail_calendar")) {
              failed = true;
              emit("linkFailed");
              return;
            }
            const frame = document.createElement("iframe");
            const url = new URL("https://app.cal.com/" + data.calLink);
            url.searchParams.set("email", data.config.email);
            frame.src = url.href;
            frame.title = "Fixture calendar";
            frame.width = "100%";
            frame.height = "320";
            frame.style.border = "0";
            frame.onload = () => emit("linkReady");
            window.addEventListener("message", (message) => {
              if (message.source === frame.contentWindow && message.data === "fixture-confirm")
                emit("bookingSuccessfulV2", {uid:"fixture-booking"});
            });
            data.elementOrSelector.append(frame);
          }
        };
      }
      root.ns = {};
      window.Cal = root;
      for (const [id, stub] of Object.entries(queued)) {
        root("init", id);
        for (const args of stub.q) root.ns[id](...args);
      }
    `,
    }),
  );
  await page.route(/^https:\/\/app\.cal\.com\/host-[ab]\/crm-demo/, (route) => {
    const url = new URL(route.request().url());
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body{margin:0;color:#173c2c;font:14px system-ui}
          article{padding:18px;border:1px solid #cde0d2;border-radius:12px;background:#fff}
          h2{font-size:18px;margin:0 0 14px} p{line-height:1.45}
          button{padding:11px 16px;border-radius:8px;border:1px solid #3d7956;background:#eef8ee;color:#15422c;font:600 14px system-ui;cursor:pointer}
          form label{display:grid;gap:6px;margin-bottom:14px} input{width:min(100%,320px);box-sizing:border-box;padding:9px;border:1px solid #9eb8a5;border-radius:6px}
        </style>
        <article><h2>January 2027</h2>${
          url.pathname.includes("host-a")
            ? "<p>No times available for this date.</p>"
            : `<p>Friday, 8 January · India Standard Time</p>
           <button onclick="this.hidden=true;document.querySelector('form').hidden=false">11:00 AM</button>
           <form hidden onsubmit="event.preventDefault();parent.postMessage('fixture-confirm','*')">
             <p>Friday, 8 January · 11:00 AM IST · Demo Host B</p>
             <label>Booking email <input type="email" required value="${url.searchParams.get("email")}"></label>
             <button>Confirm booking</button>
           </form>`
        }</article>`,
    });
  });
  return {
    leadRequests,
    checks: () => statusChecks,
    confirm: () => {
      confirmed = true;
    },
  };
}

async function openPresenters(page: Page, query: string) {
  await page.goto(`/?utm_source=qa&utm_campaign=calcom${query}`);
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await page
    .locator(".hero-masthead")
    .getByRole("button", { name: "Book Free Demo" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Choose your presenter" }),
  ).toBeVisible();
  return dialog;
}

async function choosePresenter(
  dialog: ReturnType<Page["getByRole"]>,
  host: string,
) {
  await dialog
    .getByRole("group", { name: "Demo presenters" })
    .getByText(host, { exact: true })
    .click();
  await expect(
    dialog.getByRole("radio", { name: new RegExp(host) }),
  ).toBeChecked();
  await dialog.getByRole("button", { name: `Continue with ${host}` }).click();
}

async function submitDetails(
  page: Page,
  dialog: ReturnType<Page["getByRole"]>,
) {
  await dialog.getByLabel("Full name").fill("CRM Test Guest");
  await dialog.getByLabel("Company name").fill("Example Co");
  await dialog.getByLabel("Work email").fill("guest@example.test");
  await dialog.getByLabel("Mobile (+91)", { exact: false }).fill("9876543210");
  await dialog
    .getByRole("checkbox", { name: /I agree to be contacted/ })
    .check();
  await dialog
    .getByRole("checkbox", { name: /I understand the demo is free/ })
    .check();
  const captured = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/leads" &&
      response.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "See available times" }).click();
  expect((await captured).ok()).toBe(true);
  await expect(
    dialog.getByRole("heading", { name: "Choose a date and time" }),
  ).toBeVisible({ timeout: 15000 });
}

test("switches presenter and confirms only after webhook-backed status", async ({
  page,
}, info) => {
  await page.setViewportSize(
    info.project.name === "mobile"
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
  );
  const booking = await setup(page);
  const dialog = await openPresenters(page, "");
  const picker = dialog.getByRole("group", { name: "Demo presenters" });
  await expect(picker.getByRole("radio")).toHaveCount(2);
  await picker.getByText("Demo Host A", { exact: true }).click();
  await expect(
    dialog.getByRole("button", { name: "Continue with Demo Host A" }),
  ).toBeEnabled();
  await expect(
    dialog.getByRole("button", { name: "Continue with Demo Host A" }),
  ).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: info.outputPath("presenters.png"),
    animations: "disabled",
    scale: "css",
  });
  await choosePresenter(dialog, "Demo Host A");
  await submitDetails(page, dialog);
  await expect(
    dialog
      .frameLocator("iframe")
      .getByText("No times available for this date."),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: /open the booking page/i }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Back to presenters" }).click();
  await choosePresenter(dialog, "Demo Host B");
  const frame = dialog.frameLocator("iframe");
  await frame.getByRole("button", { name: "11:00 AM" }).click();
  await expect(frame.getByLabel("Booking email")).toHaveValue(
    "guest@example.test",
  );
  await expect(
    frame.getByText("Friday, 8 January · 11:00 AM IST · Demo Host B"),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("review.png"), scale: "css" });
  await frame.getByRole("button", { name: "Confirm booking" }).click();
  await expect.poll(booking.checks).toBeGreaterThan(0);
  await expect(dialog.getByText(/waiting for confirmation/i)).toBeVisible();
  await expect(dialog.locator('[aria-current="step"]')).toContainText(
    "Confirmation",
  );
  await expect(
    dialog.getByRole("heading", { name: "You’re booked." }),
  ).toHaveCount(0);
  const conversions = () =>
    page.evaluate(() =>
      window.dataLayer.filter(
        (entry) =>
          (entry as { event?: string }).event === "demo_booking_confirmed",
      ),
    );
  expect(await conversions()).toEqual([]);
  booking.confirm();
  await expect(
    dialog.getByText(/meeting with Demo Host B is confirmed/i),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("confirmed.png"),
    scale: "css",
  });
  expect(await conversions()).toEqual([
    { event: "demo_booking_confirmed", event_id: "fixture-booking" },
  ]);
  expect(booking.leadRequests).toHaveLength(1);
  expect(booking.leadRequests[0]).toMatchObject({
    attribution: { utm_source: "qa", utm_campaign: "calcom" },
    analytics_consent: true,
  });
});

test("retries an embed error and offers the existing plan enquiry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setup(page);
  const dialog = await openPresenters(page, "&fail_calendar=1");
  const first = dialog.getByRole("radio", { name: /Demo Host A/ });
  await first.press("Space");
  await expect(first).toBeChecked();
  await dialog
    .getByRole("button", { name: "Continue with Demo Host A" })
    .press("Enter");
  await submitDetails(page, dialog);
  await expect(
    dialog.getByText("We couldn’t load this presenter’s calendar."),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Ask about CRM plans" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Retry calendar" }).click();
  await expect(
    dialog
      .frameLocator("iframe")
      .getByText("No times available for this date."),
  ).toBeVisible();
  expect(await dialog.evaluate((element) => element.scrollWidth)).toBe(
    await dialog.evaluate((element) => element.clientWidth),
  );
});
