import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function rejectCookies(page: Page) {
  await page.getByRole("button", { name: "Reject", exact: true }).click();
}
async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
async function fillBase(page: Page) {
  await page.getByLabel("Company name").fill("Example Company");
  await page.getByLabel("Full name").fill("Test Person");
  await page.getByLabel("Work email").fill("browser@example.test");
  await page.getByLabel("Mobile (+91)", { exact: false }).fill("9876543210");
  await choose(page, "Team size", "1–5");
  await page.getByRole("checkbox").check();
}
async function fillContactDetails(page: Page) {
  await page.getByLabel("Company name").fill("Example Company");
  await page.getByLabel("Full name").fill("Test Person");
  await page.getByLabel("Work email").fill("browser@example.test");
  await page.getByLabel("Mobile (+91)", { exact: false }).fill("9876543210");
  await page.getByRole("checkbox", { name: /I agree to be contacted/ }).check();
  await page
    .getByRole("checkbox", { name: /I understand the demo is free/ })
    .check();
}
async function checkDemoConsents(page: Page) {
  await page.getByRole("checkbox", { name: /I agree to be contacted/ }).check();
  await page
    .getByRole("checkbox", { name: /I understand the demo is free/ })
    .check();
}
async function mockAvailability(page: Page) {
  await page.route("**/api/availability?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const dates: string[] = [];
    for (
      let day = new Date(`${params.get("from")}T12:00:00Z`);
      day.toISOString().slice(0, 10) <= params.get("to")!;
      day.setUTCDate(day.getUTCDate() + 1)
    )
      dates.push(day.toISOString().slice(0, 10));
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
}
async function mockLead(page: Page, preview = false) {
  await page.route("**/api/leads", (route) =>
    route.fulfill({
      json: {
        leadId: "landing-e2e-lead",
        statusToken: "landing-e2e-token",
        eventId: "landing-e2e-event",
        preview,
      },
    }),
  );
}

test("sales journey shows five sample CRM stages and supports keyboard and touch", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await rejectCookies(page);
  const journey = page.locator("#how-it-works");
  const tablist = journey.getByRole("tablist", {
    name: "Sales journey stages",
  });
  const tabs = tablist.getByRole("tab");
  const panel = journey.getByRole("tabpanel");
  const stages = [
    ["Capture", "New enquiry"],
    ["Qualify", "Contacted"],
    ["Follow Up", "Open task"],
    ["Demonstrate", "Demo booked"],
    ["Convert", "Won"],
  ];
  await expect(tabs).toHaveCount(stages.length);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  for (const [label, status] of stages) {
    const tab = tablist.getByRole("tab", { name: label, exact: true });
    if (mobile) await tab.tap();
    else await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(tablist.getByRole("tab", { selected: true })).toHaveCount(1);
    await expect(panel.getByText(status, { exact: true })).toBeVisible();
    await expect(panel.getByText("Sample data", { exact: true })).toBeVisible();
    await expect(panel.getByText("Next action", { exact: true })).toBeVisible();
    await expect(panel.locator(".process-workspace")).toHaveCSS(
      "animation-name",
      "none",
    );
  }
  await tabs.last().focus();
  await page.keyboard.press("Home");
  await expect(tabs.first()).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(tabs.last()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(2)).toBeFocused();
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Tab");
  await expect(panel).toBeFocused();
  if (mobile) {
    await page.setViewportSize({ width: 320, height: 568 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await expect(tabs.last()).toBeInViewport();
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await panel.blur();
  await journey.screenshot({
    path: info.outputPath("sales-journey.png"),
    scale: "css",
    animations: "disabled",
    style:
      ".site-header, .mobile-cta, .cookie-settings, .skip-link { visibility: hidden; }",
  });
});

test("sales workflow orbit responds to selection and keeps the booking CTA", async ({
  page,
}, info) => {
  if (info.project.name === "mobile") {
    await page.setViewportSize({ width: 320, height: 568 });
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await rejectCookies(page);
  const workflow = page.getByRole("group", { name: "Bizgenix CRM modules" });
  await workflow.scrollIntoViewIfNeeded();
  const orbit = workflow.locator(".proof-orbit-track").first();
  const position = () =>
    orbit.evaluate((element) => getComputedStyle(element).transform);
  const startingPosition = await position();
  await expect.poll(position).not.toBe(startingPosition);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(orbit).toHaveCSS("animation-name", "none");
  const detail = workflow.locator("#proof-stage-detail");
  await expect(detail).toContainText("View and organize inbound enquiries");
  await expect(workflow.getByText("Sample workflow")).toHaveCount(0);
  const dashboard = workflow.getByRole("button", {
    name: "Overview Dashboard",
  });
  await dashboard.press("Enter");
  await expect(dashboard).toHaveAttribute("aria-pressed", "true");
  await expect(detail).toContainText("lead activity and follow-up status");
  await workflow.getByRole("button", { name: "Follow-ups" }).click();
  await expect(dashboard).toHaveAttribute("aria-pressed", "false");
  await expect(detail).toContainText("a call, reply or demo confirmation");
  await expect(detail.locator("> div")).toHaveCSS("animation-name", "none");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(overflow).toBe(0);
  await page.getByRole("button", { name: "See the CRM in Action" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("tour booking preserves campaign data and tracks only the confirmed conversion", async ({
  page,
}, info) => {
  await mockAvailability(page);
  let attempts = 0;
  await page.route("**/api/bookings", async (route) => {
    attempts += 1;
    const data = route.request().postDataJSON();
    await route.fulfill(
      attempts === 1
        ? {
            status: 503,
            json: { error: "Sample calendar provider is unavailable." },
          }
        : {
            json: {
              status: "CONFIRMED",
              uid: "sample:tour-booking",
              startAt: data.startAt,
              timezone: "Asia/Kolkata",
            },
          },
    );
  });
  await page.goto("/?utm_source=sample&utm_medium=qa&utm_campaign=local_tour");
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  const demo = page.locator("bizgenix-crm-demo");
  await demo.getByRole("button", { name: "Start Demo" }).click();
  const tour = demo.locator(".tour-panel");
  for (let index = 0; index < 4; index++)
    await tour.getByRole("button", { name: "Next" }).click();
  await tour.getByRole("button", { name: "Back" }).click();
  await tour.getByRole("button", { name: "Next" }).click();
  const events = () =>
    page.evaluate(() =>
      window.dataLayer.filter(
        (entry): entry is { event: string } =>
          Boolean(entry && typeof entry === "object" && "event" in entry) &&
          /^(crm_tour_|demo_booking_)/.test(
            String((entry as { event: string }).event),
          ),
      ),
    );
  await demo
    .locator('[slot="tour-booking"]')
    .getByRole("button", { name: "Book a Demo for Your Team" })
    .click();
  await fillContactDetails(page);
  const fixtureEmail = `tour-${info.project.name}@example.test`;
  await page.getByLabel("Work email").fill(fixtureEmail);
  const leadResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/leads") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Continue to choose a time" }).click();
  const lead = await leadResponse;
  expect(lead.ok()).toBe(true);
  expect(await lead.json()).toMatchObject({
    leadId: expect.any(String),
    preview: false,
  });
  expect(lead.request().postDataJSON()).toMatchObject({
    attribution: {
      utm_source: "sample",
      utm_medium: "qa",
      utm_campaign: "local_tour",
    },
    analytics_consent: true,
  });
  await page.getByRole("button", { name: /10:30 am with Engineer 1/i }).click();
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(
    page.getByText("Sample calendar provider is unavailable."),
  ).toBeVisible();
  expect((await events()).map((entry) => entry.event)).toEqual([
    "crm_tour_started",
    "crm_tour_completed",
    "demo_booking_opened",
  ]);
  await page.getByRole("button", { name: "Check and retry booking" }).click();
  await expect(
    page.getByRole("heading", { name: /You’re booked/ }),
  ).toBeVisible();
  expect(await events()).toEqual([
    { event: "crm_tour_started", surface: "crm_preview" },
    { event: "crm_tour_completed", surface: "crm_preview" },
    { event: "demo_booking_opened", source: "guided_tour" },
    { event: "demo_booking_confirmed", event_id: "sample:tour-booking" },
  ]);
});
test("approved content, responsive layout and screenshot", async ({
  page,
}, info) => {
  await page.goto("/");
  await rejectCookies(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Leads Are Coming In.Are They Moving Forward?",
  );
  await expect(
    page.getByText("Available on supported configurations"),
  ).toHaveCount(3);
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByText(/Preview TODO/i)).toHaveCount(0);
  await expect(footer.getByText("Clarity for your next chapter.")).toHaveCount(
    0,
  );
  await expect(
    footer.getByRole("link", { name: "Back to top" }),
  ).toHaveAttribute("href", "#top");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/${info.project.name}-landing.png`,
    fullPage: true,
  });
});
test("demo booking saves contact details first, then shows host availability", async ({
  page,
}) => {
  await mockAvailability(page);
  await mockLead(page);
  await page.route("**/api/bookings", async (route) => {
    const data = route.request().postDataJSON();
    await route.fulfill({
      json: {
        status: "CONFIRMED",
        uid: "google:e2e-demo",
        startAt: data.startAt,
        timezone: "Asia/Kolkata",
      },
    });
  });
  await page.goto("/");
  await rejectCookies(page);
  await page.getByRole("button", { name: "Book Free Demo" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /10:30 am with Engineer 1/i }),
  ).toHaveCount(0);
  await expect(page.getByRole("combobox")).toHaveCount(0);
  const continueButton = page.getByRole("button", {
    name: "Continue to choose a time",
  });
  await expect(continueButton).toBeDisabled();
  await checkDemoConsents(page);
  await continueButton.click();
  await expect(page.getByText("Full name is required")).toBeVisible();
  await fillContactDetails(page);
  const leadRequest = page.waitForResponse(
    (r) => r.url().endsWith("/api/leads") && r.request().method() === "POST",
  );
  await continueButton.click();
  expect((await leadRequest).status()).toBe(200);
  await expect(
    page.getByText("Details saved. Now choose a time."),
  ).toBeVisible();
  await page.getByRole("button", { name: /10:30 am with Engineer 1/i }).click();
  const bookingRequest = page.waitForResponse(
    (r) => r.url().endsWith("/api/bookings") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Book this time" }).click();
  expect((await bookingRequest).status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "You’re booked." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close enquiry" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
for (const choice of ["Accept", "Reject"] as const) {
  test(`Get Started forwards current campaign to CRM registration after ${choice}`, async ({
    page,
  }) => {
    await page.goto("/?utm_source=qa&utm_campaign=launch&private_field=omit");
    await page.getByRole("button", { name: choice, exact: true }).click();
    expect(
      (await page.context().cookies()).some(
        (cookie) => cookie.name === "bizgenix-attribution",
      ),
    ).toBe(choice === "Accept");
    await page.route("https://crm.bizgenix.ai/register**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "Registered",
      }),
    );
    await page
      .getByRole("button", { name: "Get Started", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(
      "https://crm.bizgenix.ai/register?utm_source=qa&utm_campaign=launch",
    );
  });
}
test("first-visit consent leaves hero and mobile CTA controls reachable", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1280, height: 551 },
  );
  await mockAvailability(page);
  await page.goto("/");
  const banner = page.getByRole("complementary", {
    name: "Cookie preferences",
  });
  const hero = page.locator(".hero-masthead");
  await expect(hero.getByRole("heading", { level: 1 })).toBeInViewport({
    ratio: 1,
  });
  const controls = [
    hero.getByRole("button", { name: "Book Free Demo" }),
    hero.getByRole("button", { name: "Get Started" }),
    banner.getByRole("button", { name: "Accept", exact: true }),
    banner.getByRole("button", { name: "Reject", exact: true }),
  ];
  if (mobile)
    controls.push(
      ...(await page.locator(".mobile-cta").locator("button, a").all()),
    );
  for (const control of controls) {
    await expect(control).toBeInViewport({ ratio: 1 });
    const reachable = await control.evaluate((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return [left + 8, right - 8].every((x) =>
        [top + 8, bottom - 8].every((y) =>
          element.contains(document.elementFromPoint(x, y)),
        ),
      );
    });
    expect(reachable).toBe(true);
  }
  await page.screenshot({
    path: test
      .info()
      .outputPath(`first-view-${mobile ? "390x844" : "1280x551"}.png`),
  });
  await controls[0].click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
test("all plan cards open the correct enquiry on desktop and mobile", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  );
  await mockLead(page, true);
  await page.goto("/");
  await rejectCookies(page);
  const section = page.locator("#plans");
  const plans = ["5 Users", "10 Users", "Unlimited Users"];
  const actions = section.getByRole("button", {
    name: "Get Plan Details",
    exact: true,
  });
  await expect(actions).toHaveCount(plans.length);
  await expect(section).not.toContainText(/₹|\bGST\b|discount|billing/i);
  const cards = await section.getByRole("article").all();
  expect(cards).toHaveLength(plans.length);
  const boxes = await Promise.all(
    cards.map(async (card) => (await card.boundingBox())!),
  );
  for (let index = 1; index < boxes.length; index++) {
    const card = boxes[index];
    const previous = boxes[index - 1];
    if (mobile) {
      expect(card.x).toBe(previous.x);
      expect(card.y).toBeGreaterThan(previous.y + previous.height);
    } else {
      expect(card.y).toBe(previous.y);
      expect(card.height).toBe(previous.height);
      expect(card.x).toBeGreaterThan(previous.x + previous.width);
    }
  }
  if (mobile) {
    await page.setViewportSize({ width: 320, height: 568 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.mouse.move(0, 0);
  await section.screenshot({
    path: info.outputPath("plans.png"),
    scale: "css",
    animations: "disabled",
    style:
      ".site-header, .mobile-cta, .cookie-settings, .skip-link { visibility: hidden; }",
  });

  if (!mobile) {
    await actions.first().focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
  }
  for (const [index, name] of plans.entries()) {
    const card = cards[index];
    await expect(
      card.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    const action = card.getByRole("button", { name: "Get Plan Details" });
    expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (mobile) {
      await action.tap();
    } else {
      await expect(action).toBeFocused();
      expect(
        await action.evaluate((element) => element.matches(":focus-visible")),
      ).toBe(true);
      await expect(action).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Enter");
    }
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("combobox", { name: "Plan interest" }),
    ).toContainText(name);
    if (index === 0) {
      await fillBase(page);
      await dialog.getByRole("button", { name: "Send my enquiry" }).click();
      await expect(
        dialog.getByText("Your preview enquiry was saved."),
      ).toBeVisible();
    }
    if (mobile) {
      await dialog.getByRole("button", { name: "Close enquiry" }).tap();
    } else {
      await page.keyboard.press("Escape");
      await expect(action).toBeFocused();
      if (index < plans.length - 1) await page.keyboard.press("Tab");
    }
    await expect(dialog).toHaveCount(0);
  }
});
test("network failure keeps entered details and offers retry", async ({
  page,
}) => {
  await page.route("**/api/leads", (r) =>
    r.fulfill({ status: 503, json: { error: "Please try again." } }),
  );
  await page.goto("/");
  await rejectCookies(page);
  await page
    .locator("#plans")
    .getByRole("button", { name: "Get Plan Details" })
    .first()
    .click();
  await fillBase(page);
  await page.getByRole("button", { name: "Send my enquiry" }).click();
  await expect(page.getByRole("alert")).toContainText("Please try again.");
  await expect(page.getByLabel("Company name")).toHaveValue("Example Company");
});
test("consent and once-only tracking contain no PII", async ({ page }) => {
  await page.addInitScript(() => {
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (this === sessionStorage && key.startsWith("event:"))
        throw new Error("Event storage unavailable");
      return getItem.call(this, key);
    };
  });
  await mockAvailability(page);
  await mockLead(page);
  await page.route("**/api/bookings", async (route) => {
    const data = route.request().postDataJSON();
    await route.fulfill({
      json: {
        status: "CONFIRMED",
        uid: "google:tracked-demo",
        startAt: data.startAt,
        timezone: "Asia/Kolkata",
      },
    });
  });
  await page.goto("/?utm_source=qa&utm_campaign=browser");
  const consentStates = () =>
    page.evaluate(() =>
      window.dataLayer
        .filter((entry) => (entry as ArrayLike<unknown>)[0] === "consent")
        .map((entry) => Array.from(entry as ArrayLike<unknown>).slice(1)),
    );
  const denied = {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  };
  await expect.poll(consentStates).toEqual([["default", denied]]);
  expect(
    (await page.context().cookies()).some(
      ({ name }) => name === "bizgenix-attribution",
    ),
  ).toBe(false);
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  const conversions = () =>
    page.evaluate(() =>
      window.dataLayer.filter((entry) =>
        ["generate_lead", "demo_booking_confirmed"].includes(
          (entry as { event?: string }).event || "",
        ),
      ),
    );
  expect(await conversions()).toEqual([]);
  for (let visit = 0; visit < 2; visit++) {
    await page
      .getByRole("button", { name: "Book Free Demo", exact: true })
      .first()
      .click();
    const continueButton = page.getByRole("button", {
      name: "Continue to choose a time",
    });
    if (!visit) {
      await checkDemoConsents(page);
      await continueButton.click();
      await expect(page.getByLabel("Work email")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      expect(await conversions()).toEqual([]);
    }
    await fillContactDetails(page);
    await continueButton.click();
    await page
      .getByRole("button", { name: /10:30 am with Engineer 1/i })
      .click();
    await page.getByRole("button", { name: "Book this time" }).click();
    await expect(
      page.getByRole("heading", { name: "You’re booked." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close enquiry" }).click();
  }
  const entries = await page.evaluate(() => window.dataLayer);
  const leadEvents = entries.filter(
    (v) => (v as { event?: string }).event === "generate_lead",
  );
  expect(leadEvents).toHaveLength(1);
  expect(await conversions()).toHaveLength(2);
  expect(
    entries.filter(
      (v) => (v as { event?: string }).event === "demo_booking_confirmed",
    ),
  ).toEqual([
    { event: "demo_booking_confirmed", event_id: "google:tracked-demo" },
  ]);
  for (const value of ["Test Person", "browser@example.test", "9876543210"]) {
    expect(JSON.stringify(entries)).not.toContain(value);
  }
  await page.getByRole("button", { name: "Change cookie preferences" }).click();
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  expect(
    await page.evaluate(() => localStorage.getItem("bizgenix-consent-v1")),
  ).toBe("rejected");
  expect((await consentStates()).at(-1)).toEqual(["update", denied]);
  expect(
    (await page.context().cookies()).some(
      ({ name }) => name === "bizgenix-attribution",
    ),
  ).toBe(false);
});
test("keyboard dialog, FAQ and WCAG audit", async ({ page }) => {
  await page.goto("/");
  await rejectCookies(page);
  await page.getByRole("button", { name: "Is AI calling included?" }).click();
  await expect(
    page.getByText("Availability, activation and usage charges depend"),
  ).toBeVisible();
  const baseline = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(baseline.violations).toEqual([]);
  const trigger = page.getByRole("button", { name: "Book Free Demo" }).first();
  await trigger.click();
  const modal = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(modal.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
test("mobile drawer, CTA and narrow-screen overflow", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("/");
  await rejectCookies(page);
  await expect(page.locator(".mobile-cta")).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Features" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 720 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true); // The fixed bar clips instead of scrolling, so check each control fits.
  for (const control of await page
    .locator(".mobile-cta")
    .locator("button, a")
    .all()) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
});
test("WhatsApp links open the AI agent chat and track a contact click", async ({
  page,
  context,
}, info) => {
  const chat =
    "https://wa.me/918780671906?text=Hi%2C%20mujhe%20Bizgenix%20CRM%20ka%20free%20demo%20chahiye";
  await context.route("https://wa.me/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "WhatsApp" }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  const mobile = info.project.name === "mobile";
  // On phones the hero copy is hidden and the bottom bar carries WhatsApp.
  const hero = page.locator(".hero-copy a.whatsapp");
  await expect(hero).toHaveText("Chat on WhatsApp");
  await expect(hero).toHaveAttribute("href", chat);
  if (mobile) await expect(hero).toBeHidden();
  else await expect(hero).toBeVisible();
  await expect(hero).toHaveAttribute("target", "_blank");
  const footer = page.getByRole("contentinfo");
  await expect(footer.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(footer.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
    "href",
    chat,
  );
  const link = mobile
    ? page.locator(".mobile-cta").getByRole("link", { name: "WhatsApp" })
    : hero;
  await expect(link).toHaveAttribute("href", chat);
  const popup = page.waitForEvent("popup");
  await link.click();
  expect((await popup).url()).toBe(chat);
  const clicks = await page.evaluate(() =>
    window.dataLayer.filter(
      (entry) => (entry as { event?: string }).event === "whatsapp_click",
    ),
  );
  expect(clicks).toEqual([
    {
      event: "whatsapp_click",
      surface: mobile ? "mobile_bar" : "hero",
    },
  ]);
});
