import { expect, test, type Locator } from "@playwright/test";

async function expectReachable(target: Locator) {
  await expect(target).toBeVisible();
  await expect
    .poll(() =>
      target.evaluate((element) => {
        const panel = (element.getRootNode() as ShadowRoot).querySelector(
          ".tour-panel",
        )!;
        const bounds = element.getBoundingClientRect();
        const tooltip = panel.getBoundingClientRect();
        return (
          bounds.top >= 0 &&
          bounds.left >= 0 &&
          bounds.right <= innerWidth + 1 &&
          bounds.bottom < tooltip.top &&
          tooltip.right <= innerWidth + 1
        );
      }),
    )
    .toBe(true);
}

test("guided tour uses real CRM controls and preserves sample edits", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(8_000);
  if (info.project.name === "mobile") {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: "reduce" });
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const demo = page.locator("bizgenix-crm-demo");
  const start = demo.getByRole("button", { name: "Start Demo" });
  await expect(demo).toHaveCSS(
    "border-top-left-radius",
    info.project.name === "mobile" ? "16px" : "24px",
  );
  const highlight = demo.locator("[data-tour-target]");
  const panel = demo.locator(".tour-panel");
  const heading = panel.getByRole("heading");
  const next = panel.getByRole("button", { name: "Next" });
  const back = panel.getByRole("button", { name: "Back" });
  await start.click();
  await expect(panel).toHaveCSS("border-radius", "12px");
  await expect(next).toHaveCSS("border-radius", "50%");
  await expect(heading).toHaveText("Find a Lead");
  await expect(back).toBeDisabled();
  await expect(panel.getByText("Step 1 of 4")).toBeVisible();
  await expectReachable(highlight);
  await panel.getByRole("button", { name: "Go to control" }).press("Enter");
  await expect(highlight).toBeFocused();
  await highlight.fill("Harborfield Studio");
  await highlight.press("Enter");
  await demo
    .getByRole("checkbox", { name: "Select Harborfield Studio" })
    .check();
  await demo.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    demo.getByRole("checkbox", { name: "Select Harborfield Studio" }),
  ).toBeDisabled();

  await next.click();
  await expect(heading).toHaveText("Manage the Lead");
  await expectReachable(highlight);
  await highlight.click();
  const editor = demo.getByRole("dialog");
  await editor.getByLabel("Stage").selectOption({ label: "Contacted" });
  await editor.getByRole("button", { name: "Save lead" }).click();
  await expect(
    demo
      .getByRole("region", { name: "Contacted" })
      .getByText("Harborfield Studio"),
  ).toBeVisible();

  await next.click();
  await expect(heading).toHaveText("Track Team Work");
  await expectReachable(highlight);
  await highlight.selectOption("In Progress");
  await expect(highlight).toHaveValue("In Progress");
  await expectReachable(highlight);

  await next.click();
  await expect(heading).toHaveText("Review Progress");
  await expect(panel.getByText("Step 4 of 4")).toBeVisible();
  await expectReachable(highlight);
  await highlight.click();
  await expect(highlight).toHaveAttribute("aria-pressed", "true");
  await heading.press("ArrowLeft");
  await expect(heading).toHaveText("Track Team Work");
  await expect(highlight).toHaveValue("In Progress");
  await panel.getByRole("button", { name: "Restart" }).click();
  await expect(heading).toHaveText("Find a Lead");
  await next.click();
  await expect(
    demo
      .getByRole("region", { name: "Contacted" })
      .getByText("Harborfield Studio"),
  ).toBeVisible();
  await next.click();
  await expect(highlight).toHaveValue("In Progress");
  await next.click();
  await next.click();
  await expect(heading).toHaveText("Tour complete");
  await expect(highlight).toHaveCount(0);

  await demo
    .locator('[slot="tour-booking"]')
    .getByRole("button", { name: "Book a Demo for Your Team" })
    .click();
  const booking = page.getByRole("dialog");
  await expect(booking).toBeVisible();
  await page.getByRole("button", { name: "Close enquiry" }).click();
  await expect(booking).toHaveCount(0);
  await panel.getByRole("button", { name: "Explore CRM" }).click();
  await expect(panel).toBeHidden();
  const quickNav = demo.getByRole("navigation", {
    name: "CRM quick navigation",
  });
  await expect(quickNav.getByRole("button", { name: "Back" })).toBeVisible();
  await quickNav.getByRole("button", { name: "Next" }).click();
  await expect(demo.locator(".heading h2")).toHaveText("Generate Leads");
  await demo.getByRole("button", { name: "Enquiry", exact: true }).click();
  await expect(
    demo
      .getByRole("region", { name: "Contacted" })
      .getByText("Harborfield Studio"),
  ).toBeVisible();
});

test("steps can be skipped before using any demo control", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const demo = page.locator("bizgenix-crm-demo");
  const panel = demo.locator(".tour-panel");
  const next = panel.getByRole("button", { name: "Next" });
  const target = demo.locator("[data-tour-target]");
  await demo.getByRole("button", { name: "Start Demo" }).click();
  await next.click();
  await expect(target).toContainText("Harborfield Studio");
  await next.click();
  await expect(target).toHaveValue("To Do");
  await panel.getByRole("button", { name: "Skip Tour" }).click();
  await expect(panel).toBeHidden();
  await expect(target).toHaveCount(0);
  await page.goto("/product/crm-demo/index.html");
  await expect(
    demo.getByRole("navigation", { name: "Demo views" }),
  ).toBeVisible();
  await expect(demo.getByRole("button", { name: "Start Demo" })).toHaveCount(0);
  await expect(demo).toHaveCSS(
    "border-top-left-radius",
    info.project.name === "mobile" ? "16px" : "24px",
  );
});

for (const { width, height, choice } of [
  { width: 320, height: 568, choice: "Reject" },
  { width: 390, height: 844, choice: "Accept" },
]) {
  test(`first-visit cookie banner and tour remain usable at ${width}px`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "mobile",
      "Uses the mobile browser profile",
    );
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const consent = page.getByRole("complementary", {
      name: "Cookie preferences",
    });
    const storedChoice = () =>
      page.evaluate(() => localStorage.getItem("bizgenix-consent-v1"));
    await expect(consent).toBeVisible();
    expect(await storedChoice()).toBeNull();
    const demo = page.locator("bizgenix-crm-demo");
    await demo.getByRole("button", { name: "Start Demo" }).click();
    const panel = demo.locator(".tour-panel");
    const instruction = panel.locator("#tour-instruction");
    const target = demo.locator("[data-tour-target]");
    const next = panel.getByRole("button", { name: "Next" });
    const back = panel.getByRole("button", { name: "Back" });
    const bottom = async (locator: Locator) => {
      const box = (await locator.boundingBox())!;
      return box.y + box.height;
    };
    const expectNoHorizontalScroll = () =>
      expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
        )
        .toBe(0);
    const expectStack = async () => {
      await expectReachable(target);
      await expect(instruction).toBeInViewport({ ratio: 1 });
      await expect(back).toBeInViewport({ ratio: 1 });
      await expect(next).toBeInViewport({ ratio: 1 });
      await expect(
        consent.getByRole("button", { name: "Accept" }),
      ).toBeInViewport({ ratio: 1 });
      await expect(
        consent.getByRole("button", { name: "Reject" }),
      ).toBeInViewport({ ratio: 1 });
      await expect
        .poll(
          async () => (await consent.boundingBox())!.y - (await bottom(panel)),
        )
        .toBeGreaterThanOrEqual(4);
      await expectNoHorizontalScroll();
    };

    await expect(panel.getByRole("heading")).toHaveText("Find a Lead");
    await expectStack();
    await target.click();
    await expect(target).toBeFocused();
    await next.click();
    await expect(panel.getByRole("heading")).toHaveText("Manage the Lead");
    await expectStack();
    await back.click();
    await expect(panel.getByRole("heading")).toHaveText("Find a Lead");

    const originalBottom = await bottom(panel);
    await consent.locator(".cookie-copy").evaluate((element) => {
      (element as HTMLElement).style.paddingBottom = "24px";
    });
    await expect
      .poll(async () => Math.round(originalBottom - (await bottom(panel))))
      .toBe(24);
    await expectStack();
    expect(await storedChoice()).toBeNull();

    await consent.getByRole("button", { name: choice, exact: true }).click();
    await expect(consent).toHaveCount(0);
    expect(await storedChoice()).toBe(
      choice === "Accept" ? "accepted" : "rejected",
    );
    await expect.poll(() => bottom(panel)).toBeGreaterThan(originalBottom);
    await next.click();
    await expect(panel.getByRole("heading")).toHaveText("Manage the Lead");
    await expectReachable(target);
    await target.click();
    await expect(
      demo.getByRole("dialog", { name: "Edit sample lead" }),
    ).toBeVisible();
    await expectNoHorizontalScroll();
  });
}
