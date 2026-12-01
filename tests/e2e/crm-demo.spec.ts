import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

for (const route of ["/", "/product/crm-demo/index.html"]) {
  test(`sample CRM flows at ${route}`, async ({ page }) => {
    test.setTimeout(60_000);
    page.setDefaultTimeout(8_000);
    const externalRequests: string[] = [];
    await page.route("**/*", (request) => {
      const url = new URL(request.request().url());
      if (url.origin === "http://localhost:3100") return request.continue();
      externalRequests.push(url.hostname);
      return request.abort();
    });
    await page.goto(route);
    if (route === "/") {
      await page.getByRole("button", { name: "Reject", exact: true }).click();
      await expect(
        page.getByRole("link", { name: "Standalone Demo" }),
      ).toHaveAttribute("href", "/product/crm-demo/index.html");
      await page
        .getByRole("button", { name: "Explore CRM", exact: true })
        .click();
    }
    const demo = page.locator("bizgenix-crm-demo");
    const nav = demo.getByRole("navigation", { name: "Demo views" });
    const open = (name: string) =>
      nav.getByRole("button", { name, exact: true }).click();
    const settings = demo.locator(".rail-settings");
    const admin = demo.getByRole("navigation", { name: "Admin area" });
    const tab = (name: string) =>
      admin.getByRole("button", { name, exact: true }).click();
    const dialog = demo.getByRole("dialog");

    await expect(
      demo.getByRole("region", { name: "Bizgenix CRM interactive demo" }),
    ).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(await page.evaluate(() => innerWidth));
    await open("LinkedIn Leads");
    await demo
      .getByRole("searchbox", { name: "Search LinkedIn Leads" })
      .fill("IT Manager in Ahmedabad");
    await demo.getByRole("button", { name: "Search LinkedIn Leads" }).click();
    await demo.getByRole("checkbox", { name: "Select Riya Desai" }).check();
    await demo.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      demo.getByRole("checkbox", { name: "Select Riya Desai" }),
    ).toBeDisabled();
    await open("Generate Leads");
    await demo
      .getByRole("searchbox", { name: "Search Generate Leads" })
      .fill("Real estate in Mumbai");
    await demo
      .locator(".discovery-search")
      .getByRole("button", { name: "Generate Leads" })
      .click();
    await demo
      .getByRole("checkbox", { name: "Select Seabrook Property Studio" })
      .check();
    await demo.getByRole("button", { name: "Save", exact: true }).click();

    await settings.click();
    await tab("Product Enquiry");
    await demo.getByLabel("Product name").fill('Audit product, "Plus"');
    await demo.getByLabel(/Pricing/).fill("1234.56");
    await demo.getByRole("button", { name: "+ Add", exact: true }).click();
    await open("Enquiry");
    await demo.getByRole("button", { name: "New lead" }).click();
    const company = '=Sample, "Test"';
    await dialog.getByLabel("Sample company").fill(company);
    await dialog
      .getByLabel("Product Enquiry")
      .selectOption({ label: 'Audit product, "Plus"' });
    await expect(dialog.getByLabel(/Sample deal value/)).toHaveValue("1234.56");
    await dialog.getByLabel(/Follow-up/).fill("Review sample quote");
    await dialog.getByRole("button", { name: "Save lead" }).click();
    await settings.click();
    await tab("Product Enquiry");
    await demo
      .getByRole("button", { name: 'Remove Audit product, "Plus"' })
      .click();
    await open("Enquiry");
    await demo.getByRole("button", { name: new RegExp("Sample,") }).click();
    await expect(dialog.getByLabel(/Sample deal value/)).toHaveValue("1234.56");
    await expect(
      dialog.getByLabel("Product Enquiry").locator("option:checked"),
    ).toHaveText('Audit product, "Plus" (archived)');
    await dialog.getByLabel("Stage").selectOption({ label: "Contacted" });
    await dialog.getByRole("button", { name: "Save lead" }).click();
    await open("Dashboard");
    await demo.getByRole("button", { name: "Follow-ups", exact: true }).click();
    await demo
      .getByRole("button", { name: `Complete follow-up for ${company}` })
      .click();
    await expect(demo.getByRole("status")).toContainText("Follow-up completed");

    await settings.click();
    await tab("Audit Logs");
    await demo
      .getByLabel("Filter audit events")
      .selectOption({ label: "LEAD UPDATED" });
    await expect(
      demo.getByText(`Target: ${company}`, { exact: true }),
    ).toBeVisible();
    await tab("Data Export");
    const downloadPromise = page.waitForEvent("download");
    await demo.getByRole("button", { name: "Export Leads (CSV)" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("sample-crm-leads.csv");
    const csv = await readFile((await download.path())!, "utf8");
    expect(csv).toContain(`"'=Sample, ""Test"""`);
    expect(csv).toContain(
      `"Audit product, ""Plus""","1234.56","Review sample quote"`,
    );
    expect(csv).toContain("Riya Desai");
    expect(csv).toContain("Seabrook Property Studio");

    await open("Sprint");
    await demo.getByRole("button", { name: "New Sprint" }).click();
    await dialog.getByLabel("Sprint name").fill("Sample launch sprint");
    await dialog.getByLabel("Start date").fill("2026-11-25");
    await dialog.getByLabel("End date").fill("2026-12-02");
    await dialog.getByRole("button", { name: "Save Sprint" }).click();
    await open("Kanban Board");
    await demo
      .getByLabel("Sprint", { exact: true })
      .selectOption({ label: "Sample launch sprint" });
    const create = demo.getByRole("button", { name: "Create Task" });
    await create.click();
    await expect(dialog.getByLabel("Due Date")).toHaveAttribute("required", "");
    await dialog
      .getByRole("textbox", { name: /^Title/ })
      .fill("Review sample quote");
    await dialog.getByLabel("Due Date").fill("2026-12-01");
    await dialog.getByRole("button", { name: "Create Task" }).click();
    const status = demo.getByLabel("Status for Review sample quote");
    await expect(
      demo
        .getByRole("region", { name: "To Do", exact: true })
        .getByText("Review sample quote"),
    ).toBeVisible();
    for (const lane of ["In Progress", "In Review", "Blocked", "Done"]) {
      await status.selectOption(lane);
      await expect(
        demo
          .getByRole("region", { name: lane, exact: true })
          .getByText("Review sample quote"),
      ).toBeVisible();
    }

    await settings.click();
    await tab("Customize Sidebar");
    const linkedin = demo.getByRole("switch", { name: "LinkedIn Leads" });
    await linkedin.uncheck();
    await demo.getByRole("button", { name: "Save Preferences" }).click();
    await expect(
      nav.getByRole("button", { name: "LinkedIn Leads" }),
    ).toHaveCount(0);
    await page.reload();
    if (route === "/") {
      await demo
        .getByRole("button", { name: "Explore CRM", exact: true })
        .click();
    }
    await expect(
      nav.getByRole("button", { name: "LinkedIn Leads" }),
    ).toHaveCount(0);
    await expect(
      nav.getByRole("button", { name: "Dashboard", exact: true }),
    ).toBeVisible();
    await expect(settings).toBeVisible();
    await settings.click();
    await tab("Customize Sidebar");
    await linkedin.check();
    await demo.getByRole("button", { name: "Save Preferences" }).click();
    await expect(
      nav.getByRole("button", { name: "LinkedIn Leads" }),
    ).toBeVisible();
    await linkedin.uncheck();
    await demo.getByRole("button", { name: "Save Preferences" }).click();
    await demo.getByRole("button", { name: "Reset demo" }).click();
    await expect(
      nav.getByRole("button", { name: "LinkedIn Leads" }),
    ).toBeVisible();
    expect(externalRequests).toEqual([]);
  });
}

test("sample CRM modules and settings stay local", async ({ page }) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(8_000);
  await page.goto("/product/crm-demo/index.html");
  const demo = page.locator("bizgenix-crm-demo");
  const nav = demo.getByRole("navigation", { name: "Demo views" });
  const admin = demo.getByRole("navigation", { name: "Admin area" });
  const settings = demo.locator(".rail-settings");
  const dialog = demo.getByRole("dialog");
  const tab = (name: string) =>
    admin.getByRole("button", { name, exact: true }).click();
  for (const name of [
    "Dashboard",
    "Email/WhatsApp Templates",
    "Integrations",
    "Team",
    "Departments",
    "Attendance",
    "Leave",
    "Monitoring",
    "Reports",
    "Invoice & Billing",
    "SLA",
    "FasterQ",
    "BizgenixVoice",
    "BizgenixChat",
  ]) {
    const button = nav.getByRole("button", { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(demo.locator(".content")).not.toBeEmpty();
  }

  const leaderboard = nav.getByRole("button", {
    name: "Leaderboard",
    exact: true,
  });
  await leaderboard.click();
  const ranking = demo.locator(".ranking-results");
  await expect(ranking).not.toBeEmpty();
  const initialRanking = await ranking.innerText();
  await settings.click();
  await tab("Leaderboard Points");
  await demo.getByLabel("Points per present day").fill("50");
  await demo.getByRole("button", { name: "Save Scoring Rules" }).click();
  await leaderboard.click();
  await expect(ranking).not.toHaveText(initialRanking);

  await settings.click();
  await tab("Role Permissions");
  await demo.getByLabel("Select role").selectOption("Super Admin");
  await expect(
    demo.getByText(/SUPER ADMIN always has full access/),
  ).toBeVisible();
  await expect(
    demo.getByRole("button", { name: "Save Permissions" }),
  ).toHaveCount(0);
  await demo.getByRole("button", { name: "Create Role" }).click();
  await dialog.getByLabel("Role name").fill("Sample coordinator");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const dashboardRules = demo
    .locator("details.admin-permission")
    .filter({ hasText: "Dashboard" })
    .first();
  const viewPermission = dashboardRules.getByRole("checkbox", {
    name: "View",
    exact: true,
  });
  await dashboardRules.locator("summary").click();
  await viewPermission.check();
  await demo.getByRole("button", { name: "Save Permissions" }).click();
  const scope = demo.getByLabel("Department scope");
  await scope.selectOption({ index: 1 });
  await dashboardRules.locator("summary").click();
  await expect(viewPermission).not.toBeChecked();
  await scope.selectOption("");
  await dashboardRules.locator("summary").click();
  await expect(viewPermission).toBeChecked();

  await tab("Work Timing");
  const shift = demo
    .locator('form[data-admin-form="timing"] input[type="time"]')
    .first();
  await shift.fill("08:15");
  await demo.getByRole("button", { name: "Save Work Timing" }).click();
  await demo
    .getByRole("button", { name: "Per department", exact: true })
    .click();
  await shift.fill("10:30");
  await demo.getByRole("button", { name: "Save Work Timing" }).click();
  await demo.getByRole("button", { name: "Whole organisation" }).click();
  await expect(shift).toHaveValue("08:15");
  await demo
    .getByRole("button", { name: "Per department", exact: true })
    .click();
  await expect(shift).toHaveValue("10:30");

  await tab("Calls");
  await demo.getByRole("button", { name: "Purchase Bizgenix Call" }).click();
  await demo.getByRole("button", { name: "Activate Bizgenix Call" }).click();
  await dialog.getByRole("button", { name: "Activate Demo" }).click();
  await expect(
    demo.getByRole("button", { name: "Assign Extension" }),
  ).toBeVisible();
  await settings.click();
  await tab("Call AI");
  const goodMarks = demo.getByLabel("Good", { exact: true });
  const originalCount = await goodMarks.count();
  await demo.getByRole("button", { name: "Add Parameter" }).click();
  await expect(goodMarks).toHaveCount(originalCount + 1);
  await demo
    .getByRole("button", { name: "Remove", exact: true })
    .last()
    .click();
  await expect(goodMarks).toHaveCount(originalCount);
  const originalMark = await goodMarks.first().inputValue();
  await goodMarks.first().fill("0");
  const saveCallAi = demo.locator(
    '[data-admin-form="call-ai"] button[type="submit"]',
  );
  await saveCallAi.click();
  await expect(goodMarks.first()).toHaveJSProperty(
    "validationMessage",
    "Good marks must add up to 100.",
  );
  await goodMarks.first().fill(originalMark);
  await saveCallAi.click();
  await expect(goodMarks.first()).toHaveJSProperty("validationMessage", "");

  await tab("Active Sessions");
  await demo
    .locator(".admin-session-history")
    .getByRole("button", { name: "Next", exact: true })
    .click();
  await expect(demo.getByText(/Showing page 2 of/)).toBeVisible();
  const search = demo.getByRole("searchbox", {
    name: "Search person or email",
  });
  await search.fill("missing-sample-record");
  await expect(demo.getByText("No matching sample sessions.")).toBeVisible();
  await search.clear();
  await demo.getByLabel("Session date").fill("2026-01-01");
  await expect(demo.getByText("No matching sample sessions.")).toBeVisible();
  await demo.getByRole("button", { name: "Clear All", exact: true }).click();
  await dialog.getByRole("button", { name: "Clear All", exact: true }).click();
  await expect(
    demo.getByRole("button", { name: "Clear All", exact: true }),
  ).toBeDisabled();

  await tab("Google Calendar Monitor");
  await expect(demo.getByText(/No salesperson has connected/)).toBeVisible();
  await tab("Payment Gateways");
  for (const name of ["Razorpay", "Cashfree", "Stripe", "PhonePe"]) {
    await demo.getByRole("switch", { name }).check();
  }
  await demo
    .getByLabel(/Webhook Base URL/)
    .fill("https://payments.example.invalid");
  await demo.getByRole("button", { name: "Save Changes" }).click();
  await expect(demo.getByLabel(/Webhook Base URL/)).toHaveValue(
    "https://payments.example.invalid",
  );
  for (const name of ["Razorpay", "Cashfree", "Stripe", "PhonePe"]) {
    await expect(demo.getByRole("switch", { name })).toBeChecked();
  }
});
