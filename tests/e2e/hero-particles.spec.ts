import { expect, test } from "@playwright/test";

test("hero particles compose, animate and pause without blocking the hero links", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1280, height: 551 },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Reject", exact: true }).click();

  const masthead = page.locator(".hero-masthead");
  const canvas = masthead.locator("canvas");
  const sample = () =>
    canvas.evaluate((element: HTMLCanvasElement) => {
      const context = element.getContext("2d")!;
      const pixels = context.getImageData(
        0,
        0,
        element.width,
        element.height,
      ).data;
      let checksum = 0;
      for (let index = 3; index < pixels.length; index += 79 * 4) {
        checksum = (Math.imul(checksum, 31) + pixels[index]) >>> 0;
      }
      return {
        checksum,
        hasPaint: pixels.some((value, index) => index % 4 === 3 && value > 0),
      };
    });
  await expect(canvas).toHaveAttribute("data-motion", "paused");
  await expect.poll(async () => (await sample()).hasPaint).toBe(true);
  const still = (await sample()).checksum;
  await page.waitForTimeout(180);
  expect((await sample()).checksum).toBe(still);
  await expect(canvas).toHaveCSS("pointer-events", "none");
  expect(await canvas.boundingBox()).toEqual(await masthead.boundingBox());
  await expect(
    page.locator(".hero-content").getByText("Sample workflow"),
  ).toHaveCount(0);
  const heroBox = (await masthead.boundingBox())!;
  const demoBox = (await page.locator("#interactive-demo").boundingBox())!;
  expect(demoBox.y - (heroBox.y + heroBox.height)).toBeLessThanOrEqual(55);
  await expect(masthead.getByRole("heading", { level: 1 })).toBeInViewport({
    ratio: 1,
  });
  const book = masthead.getByRole("button", { name: "Book Free Demo" });
  const start = masthead.getByRole("link", { name: "Chat on WhatsApp" });
  await expect(book).toBeInViewport({ ratio: 1 });
  await expect(start).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    mobile ? 390 : 1280,
  );

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(canvas).toHaveAttribute("data-motion", "playing");
  const initial = (await sample()).checksum;
  await expect.poll(async () => (await sample()).checksum).not.toBe(initial);

  await page.evaluate(() =>
    window.scrollTo({ top: 1400, behavior: "instant" }),
  );
  await expect(canvas).not.toBeInViewport();
  await expect(canvas).toHaveAttribute("data-motion", "paused");
  const paused = (await sample()).checksum;
  await page.waitForTimeout(180);
  expect((await sample()).checksum).toBe(paused);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(canvas).toHaveAttribute("data-motion", "playing");
  await book.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
