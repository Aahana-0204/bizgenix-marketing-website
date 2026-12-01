import { expect, test } from "@playwright/test";

test("compact preview rotates, pauses, and stops on guided entry", async ({
  page,
}, info) => {
  if (info.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const epoch = new Date("2026-11-25T12:00:00Z");
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(new Date(epoch.getTime() + 60_000));
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const demo = page.locator("bizgenix-crm-demo");
  const preview = demo.getByRole("region", { name: "CRM preview" });
  const scene = preview.getByRole("heading");
  const isObserved = () =>
    demo.evaluate(
      (element) =>
        (element as HTMLElement & { previewVisible: boolean }).previewVisible,
    );
  const scrollToPreview = () =>
    preview.evaluate((element) => {
      const heroBottom = document
        .querySelector(".hero-masthead")!
        .getBoundingClientRect().bottom;
      window.scrollBy({
        top: Math.max(element.getBoundingClientRect().top - 90, heroBottom + 1),
        behavior: "instant",
      });
    });
  await scrollToPreview();
  await expect(page.locator(".hero-particles")).not.toBeInViewport();
  await expect(page.locator(".hero-particles")).toHaveAttribute(
    "data-motion",
    "paused",
  );
  await expect.poll(isObserved).toBe(true);
  await expect(scene).toHaveText("Dashboard");
  await expect(demo.getByRole("button", { name: /^(Back|Next)$/ })).toHaveCount(
    0,
  );
  await expect(
    demo.getByRole("navigation", { name: "Demo views" }),
  ).toHaveCount(0);

  const dimensions = () =>
    preview.evaluate((element) => ({
      frame: element.clientHeight,
      content: element.scrollHeight,
      page: document.documentElement.scrollHeight,
      viewport: innerHeight,
      width: innerWidth,
      pageWidth: document.documentElement.scrollWidth,
    }));
  const initial = await dimensions();
  const expectedHeight =
    info.project.name === "mobile"
      ? 302
      : Math.min(480, Math.max(320, initial.viewport / 2));
  expect(initial.frame).toBeCloseTo(expectedHeight, -1);
  expect(initial.content).toBe(initial.frame);
  expect(initial.pageWidth).toBe(initial.width);
  for (const title of ["Find a Lead", "Manage a Lead", "Kanban", "Dashboard"]) {
    await page.clock.runFor(5100);
    await expect(scene).toHaveText(title);
    const current = await dimensions();
    expect(current.frame).toBe(initial.frame);
    expect(current.content).toBe(initial.frame);
    expect(current.page).toBe(initial.page);
    expect(current.pageWidth).toBe(current.width);
  }
  await preview.getByRole("button", { name: "Pause preview" }).click();
  await page.clock.runFor(6000);
  await expect(scene).toHaveText("Dashboard");
  await preview.getByRole("button", { name: "Play preview" }).click();
  await page.clock.runFor(5100);
  await expect(scene).toHaveText("Find a Lead");
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  await expect(preview).not.toBeInViewport();
  await expect.poll(isObserved).toBe(false);
  await page.clock.fastForward(11_000);
  await expect(scene).toHaveText("Find a Lead");
  await scrollToPreview();
  await expect.poll(isObserved).toBe(true);
  await page.clock.runFor(5100);
  await expect(scene).toHaveText("Manage a Lead");
  await preview.getByRole("button", { name: "Start Demo" }).click();
  const tour = demo.getByRole("region", { name: "Find a Lead" });
  await expect(preview).toBeHidden();
  await expect(tour.getByRole("button", { name: "Back" })).toBeVisible();
  await expect(tour.getByRole("button", { name: "Next" })).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(tour).toBeVisible();
  await expect(demo.locator(".preview-scene h2")).toHaveText("Manage a Lead");
});

test("reduced motion stays still until Play and interactive entries use arrows", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const demo = page.locator("bizgenix-crm-demo");
  const preview = demo.getByRole("region", { name: "CRM preview" });
  await preview.scrollIntoViewIfNeeded();
  await expect(
    preview.getByRole("button", { name: "Play preview" }),
  ).toBeVisible();
  await page.clock.runFor(11_000);
  await expect(preview.getByRole("heading")).toHaveText("Dashboard");
  await preview.getByRole("button", { name: "Play preview" }).click();
  await page.clock.runFor(5100);
  await expect(preview.getByRole("heading")).toHaveText("Find a Lead");
  await expect(preview.getByRole("searchbox")).toHaveValue(
    "IT companies in Ahmedabad",
  );
  await expect(
    preview.getByText("Juniper Network Studio", { exact: true }),
  ).toBeVisible();
  await expect(preview.locator(".preview-camera")).toHaveCSS(
    "transform",
    "none",
  );
  await expect(preview.locator(".preview-cursor")).toBeHidden();
  await preview.getByRole("button", { name: "Explore CRM" }).click();

  const quickNav = demo.getByRole("navigation", {
    name: "CRM quick navigation",
  });
  const views = demo.getByRole("navigation", { name: "Demo views" });
  const heading = demo.locator(".heading h2");
  const next = quickNav.getByRole("button", { name: "Next" });
  const back = quickNav.getByRole("button", { name: "Back" });
  await expect(next).toBeVisible();
  await expect(back).toBeVisible();
  await next.click();
  await expect(heading).toHaveText("Generate Leads");
  await expect(views.locator('[data-view="google"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(demo.locator("[data-workspace-target]")).toHaveValue("");
  await back.click();
  await expect(heading).toHaveText("Overview Dashboard");
  await views.getByRole("button", { name: "Reports", exact: true }).click();
  await expect(heading).toHaveText("Reports");
  await page.clock.runFor(11_000);
  await expect(heading).toHaveText("Reports");

  await page.getByRole("link", { name: "Standalone Demo" }).click();
  await expect(page).toHaveURL(/\/product\/crm-demo\/index\.html$/);
  await expect(preview).toHaveCount(0);
  await expect(back).toBeVisible();
  await next.click();
  await expect(heading).toHaveText("Generate Leads");
  await page.clock.runFor(11_000);
  await expect(heading).toHaveText("Generate Leads");
});

test("the sample camera types and searches without moving the page or editing the workspace", async ({
  page,
}, info) => {
  if (info.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const epoch = new Date("2026-11-25T12:00:00Z");
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(new Date(epoch.getTime() + 60_000));
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (
      ...args: Parameters<Element["animate"]>
    ) {
      if (this.matches(".preview-ripple, .content")) {
        const count = Number(this.getAttribute("data-test-animation-count"));
        this.setAttribute("data-test-animation-count", String(count + 1));
      }
      return animate.apply(this, args);
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const demo = page.locator("bizgenix-crm-demo");
  const preview = demo.getByRole("region", { name: "CRM preview" });
  const scene = preview.locator(".preview-scene");
  const input = preview.getByRole("searchbox");
  const target = preview.locator("[data-preview-focus]");
  await preview.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      demo.evaluate(
        (el) =>
          (el as HTMLElement & { previewVisible: boolean }).previewVisible,
      ),
    )
    .toBe(true);
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  const frame = await preview.boundingBox();
  await page.clock.runFor(6400);
  await expect(preview.getByRole("heading")).toHaveText("Find a Lead");
  await expect(preview.locator(".preview-cursor")).toBeVisible();
  await expect(target).toHaveAttribute("data-preview-control", "query");
  const partial = await input.inputValue();
  expect(partial.length).toBeGreaterThan(0);
  expect(partial.length).toBeLessThan("IT companies in Ahmedabad".length);
  expect("IT companies in Ahmedabad").toContain(partial);
  await expect(preview.locator(".preview-camera")).not.toHaveCSS(
    "transform",
    "none",
  );
  await expect(scene).toHaveCSS("overflow", "clip");
  const expectTargetInFrame = async () => {
    const clip = (await scene.boundingBox())!;
    for (const visible of [target, preview.locator(".preview-feature")]) {
      const box = (await visible.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(clip.x);
      expect(box.y).toBeGreaterThanOrEqual(clip.y);
      expect(box.x + box.width).toBeLessThanOrEqual(clip.x + clip.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(clip.y + clip.height + 1);
    }
  };
  await expectTargetInFrame();
  const ripple = preview.locator(".preview-ripple");
  await expect(ripple).toHaveAttribute("data-test-animation-count", "1");
  await page.clock.runFor(1650);
  await expect(input).toHaveValue("IT companies in Ahmedabad");
  await expect(target).toHaveAttribute("data-preview-control", "search");
  await expect(
    preview.getByText("Juniper Network Studio", { exact: true }),
  ).toBeVisible();
  await expect(ripple).toHaveAttribute("data-test-animation-count", "2");
  await expectTargetInFrame();
  await page.clock.runFor(800);
  await expect(target).toHaveAttribute("data-preview-control", "result");
  await expect(
    preview.getByText("Juniper Network Studio", { exact: true }),
  ).toBeVisible();
  await expectTargetInFrame();
  await page.clock.runFor(400);
  await expect(target).toHaveAttribute("aria-pressed", "true");
  await page.clock.runFor(2100);
  await expect(preview.getByRole("heading")).toHaveText("Manage a Lead");
  const pipeline = preview.getByRole("group", { name: "Lead pipeline" });
  await expect(
    pipeline.locator('[data-preview-stage="contacted"]'),
  ).toContainText("Juniper Network Studio");
  await expectTargetInFrame();
  await page.clock.runFor(5000);
  await expect(preview.getByRole("heading")).toHaveText("Kanban");
  await expect(
    preview.locator('[data-preview-lane="In Progress"]'),
  ).toContainText("Prepare implementation checklist");
  await expectTargetInFrame();
  expect(await preview.boundingBox()).toEqual(frame);
  expect(await page.evaluate(() => ({ x: scrollX, y: scrollY }))).toEqual(
    scroll,
  );

  await preview.getByRole("button", { name: "Explore CRM" }).click();
  const quick = demo.getByRole("navigation", { name: "CRM quick navigation" });
  await quick.getByRole("button", { name: "Next" }).click();
  const manual = demo.getByRole("searchbox", { name: "Search Generate Leads" });
  await expect(manual).toHaveAttribute("data-workspace-target", "");
  await expect(manual).toHaveValue("");
  await expect(demo.locator(".content")).toHaveAttribute(
    "data-test-animation-count",
    /^[1-9]\d*$/,
  );
  await manual.fill("IT companies in Ahmedabad");
  await demo
    .locator(".discovery-search")
    .getByRole("button", { name: "Generate Leads" })
    .click();
  await expect(
    demo.getByRole("checkbox", { name: "Select Juniper Network Studio" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Standalone Demo" }).click();
  await quick.getByRole("button", { name: "Next" }).click();
  await expect(manual).toHaveAttribute("data-workspace-target", "");
  await expect(manual).toHaveValue("");
});
