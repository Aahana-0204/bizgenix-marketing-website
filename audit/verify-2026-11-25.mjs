import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const base = "https://getcrm.bizgenix.ai";
const viewports = [
  [320, 568],
  [360, 800],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [844, 390],
];
const engine = process.argv[2] === "edge" ? "edge" : "chrome";
const executablePath =
  engine === "edge"
    ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
    : "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({ executablePath, headless: true });
const report = {
  date: "2026-11-25 IST",
  engine,
  version: browser.version(),
  pages: [],
  routes: {},
  flows: {},
};
try {
  for (const [width, height] of engine === "edge"
    ? [
        [390, 844],
        [1366, 768],
      ]
    : viewports) {
    const context = await browser.newContext({
      viewport: { width, height },
      serviceWorkers: "block",
      ...(width < 500 ? { hasTouch: true, isMobile: true } : {}),
    });
    const page = await context.newPage();
    const errors = [];
    const attemptedAnalytics = new Set();
    let handoff;
    let mockLead = false;
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== base) {
        if (request.isNavigationRequest())
          handoff = {
            origin: url.origin,
            path: url.pathname,
            utmPreserved:
              url.searchParams.get("utm_campaign") === "verification",
          };
        if (
          /googletagmanager|google-analytics|facebook|doubleclick|googleadservices/i.test(
            url.hostname,
          )
        )
          attemptedAnalytics.add(url.hostname);
        return route.abort();
      }
      if (!["GET", "HEAD"].includes(request.method())) {
        if (mockLead && url.pathname === "/api/leads") {
          await new Promise((resolve) => setTimeout(resolve, 750));
          return route.fulfill({
            status: 503,
            json: { error: "Audit simulated a service interruption." },
          });
        }
        return route.abort();
      }
      return route.continue();
    });
    page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
    try {
      const response = await page.goto(
        base + "/?utm_source=audit&utm_medium=qa&utm_campaign=verification",
        { waitUntil: "load", timeout: 22000 },
      );
      await page.waitForTimeout(400);
      const state = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const assets = performance.getEntriesByType("resource");
        return {
          viewport: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          title: document.title,
          canonical: document.querySelector('link[rel="canonical"]')?.href,
          robots: document.querySelector('meta[name="robots"]')?.content,
          h1: document.querySelector("h1")?.innerText,
          logo: [...document.querySelectorAll(".brand img")].map((i) => ({
            src: i.getAttribute("src"),
            loaded: i.complete && i.naturalWidth > 0,
          })),
          links: [...document.querySelectorAll("a")]
            .map((a) => a.getAttribute("href"))
            .filter((h) => h?.startsWith("#"))
            .map((h) => ({
              fragment: h,
              exists: !!document.getElementById(h.slice(1)),
            })),
          ttfbMs: Math.round(nav.responseStart),
          fcpMs: Math.round(
            performance.getEntriesByName("first-contentful-paint")[0]
              ?.startTime || 0,
          ),
          scriptBytes: assets
            .filter((a) => a.initiatorType === "script")
            .reduce((sum, a) => sum + a.transferSize, 0),
          previewNotice: document.body.innerText.includes("Preview TODO"),
          footerContact: !!document.querySelector(
            'footer a[href^="mailto:"], footer a[href^="tel:"]',
          ),
        };
      });
      report.pages.push({
        size: `${width}x${height}`,
        status: response.status(),
        ...state,
        errors,
      });
      if (engine === "chrome")
        await page.screenshot({
          path: `audit/evidence/2026-11-25-${width}x${height}.png`,
          timeout: 7000,
        });
      if (width === 390 || width === 1366) {
        const flows = (report.flows[width] = {});
        const attempt = async (key, fn) => {
          try {
            flows[key] = await fn();
          } catch (error) {
            flows[key] = { blocked: String(error.message).split("\n")[0] };
          }
        };
        await attempt("consent", async () => {
          const before = await page.evaluate(() =>
            localStorage.getItem("bizgenix-consent-v1"),
          );
          await page
            .getByRole("button", {
              name: width === 390 ? "Reject" : "Accept",
              exact: true,
            })
            .click({ timeout: 4500 });
          return {
            before,
            after: await page.evaluate(() =>
              localStorage.getItem("bizgenix-consent-v1"),
            ),
            utmCookie: await page.evaluate(() =>
              document.cookie.includes("verification"),
            ),
          };
        });
        if (width === 390)
          await attempt("menu", async () => {
            const trigger = page.getByRole("button", { name: "Open menu" });
            await trigger.click({ timeout: 4500 });
            const visible = await page
              .getByRole("navigation", { name: "Mobile navigation" })
              .isVisible();
            await page.keyboard.press("Escape");
            return {
              visible,
              focus: await trigger.evaluate(
                (el) => document.activeElement === el,
              ),
            };
          });
        await attempt("demo", async () => {
          const wait = page
            .waitForResponse((r) => r.url().includes("/api/availability"), {
              timeout: 6500,
            })
            .catch(() => null);
          await page
            .getByRole("button", { name: "Book Free Demo", exact: true })
            .filter({ visible: true })
            .first()
            .click({ timeout: 4500 });
          const availability = await wait;
          const text = await page
            .getByRole("dialog")
            .innerText({ timeout: 4500 });
          if (engine === "chrome" && width === 390)
            await page.screenshot({
              path: "audit/evidence/2026-11-25-demo-mobile.png",
            });
          await page.keyboard.press("Escape");
          return { status: availability?.status(), text };
        });
        await attempt("pricing", async () => {
          const results = [];
          for (const trigger of await page
            .locator("#plans article button")
            .all()) {
            const name = await trigger.innerText();
            await trigger.click({ timeout: 4500 });
            results.push({
              name,
              title: await page
                .getByRole("dialog")
                .getByRole("heading")
                .first()
                .innerText({ timeout: 4500 }),
            });
            if (results.length === 1) {
              mockLead = true;
              await page
                .getByRole("button", { name: "Send my enquiry" })
                .click({ timeout: 4500 });
              flows.emptyErrors = await page
                .locator(".field-error")
                .allTextContents();
              if (engine === "chrome" && width === 390)
                await page.screenshot({
                  path: "audit/evidence/2026-11-25-validation-mobile.png",
                });
              await page.locator("#company_name").fill("Audit Company");
              await page.locator("#full_name").fill("Synthetic Tester");
              await page.locator("#work_email").fill("invalid-email");
              await page.locator("#mobile").fill("12");
              await page.getByRole("checkbox").check();
              const submit = page.getByRole("button", {
                name: /Send my enquiry|Sending/,
              });
              await submit.click();
              flows.malformedErrors = await page
                .locator(".field-error")
                .allTextContents();
              await page.locator("#work_email").fill("tester@example.com");
              await page.locator("#mobile").fill("9876543210");
              await page.locator("#team_size").click();
              await page.getByRole("option").first().click();
              const failure = page
                .waitForResponse((r) => r.url().endsWith("/api/leads"), {
                  timeout: 5000,
                })
                .catch(() => null);
              await submit.click();
              flows.submittingDisabled = await page
                .locator('form button[type="submit"]:disabled')
                .waitFor({ timeout: 650 })
                .then(
                  () => true,
                  () => false,
                );
              flows.mockFailureStatus = (await failure)?.status();
              flows.failureVisible = await page
                .getByText("Audit simulated a service interruption.", {
                  exact: true,
                })
                .isVisible();
              flows.valuesRetained =
                (await page.locator("#company_name").inputValue()) ===
                "Audit Company";
            }
            await page.keyboard.press("Escape");
          }
          return results;
        });
        await attempt("faq", async () => {
          const trigger = page.locator("#faqs button[aria-expanded]").first();
          await trigger.focus({ timeout: 4500 });
          await page.keyboard.press("Enter");
          const opened = await trigger.getAttribute("aria-expanded");
          await page.keyboard.press("Enter");
          return {
            opened,
            closed: await trigger.getAttribute("aria-expanded"),
          };
        });
        if (width === 1366)
          await attempt("history", async () => {
            const nav = page.getByRole("navigation", {
              name: "Main navigation",
            });
            await nav
              .getByRole("link", { name: "Features" })
              .click({ timeout: 3500 });
            const features = new URL(page.url()).hash;
            await nav
              .getByRole("link", { name: "Plans" })
              .click({ timeout: 3500 });
            const plans = new URL(page.url()).hash;
            await page.goBack({ timeout: 4500 });
            const back = new URL(page.url()).hash;
            await page.goForward({ timeout: 4500 });
            const forward = new URL(page.url()).hash;
            const refresh = (await page.reload({ timeout: 10000 })).status();
            return {
              features,
              plans,
              back,
              forward,
              refresh,
              retainedChoice: await page.evaluate(() =>
                localStorage.getItem("bizgenix-consent-v1"),
              ),
            };
          });
        flows.eventsBeforeHandoff = await page.evaluate(() =>
          (window.dataLayer || []).map((e) => e?.event).filter(Boolean),
        );
        if (width === 1366)
          await attempt("getStarted", async () => {
            const request = page
              .waitForRequest(
                (r) =>
                  r.isNavigationRequest() && new URL(r.url()).origin !== base,
                { timeout: 5000 },
              )
              .catch(() => null);
            await page
              .getByRole("button", { name: "Get Started", exact: true })
              .filter({ visible: true })
              .first()
              .click({ timeout: 4500 });
            await request;
            return handoff;
          });
        flows.attemptedAnalytics = [...attemptedAnalytics];
        flows.events = await page.evaluate(() =>
          (window.dataLayer || []).map((e) => e?.event).filter(Boolean),
        );
      }
    } catch (error) {
      report.pages.push({
        size: `${width}x${height}`,
        blocked: String(error.message).split("\n")[0],
      });
    } finally {
      await context.close();
    }
  }
  if (engine === "chrome") {
    const context = await browser.newContext();
    for (const route of [
      "/robots.txt",
      "/sitemap.xml",
      "/api/health",
      "/audit-qa-missing-page",
      "/calendar/setup",
    ]) {
      try {
        const response = await context.request.get(base + route, {
          timeout: 10000,
          maxRedirects: 0,
        });
        report.routes[route] = {
          status: response.status(),
          ...(route.includes(".") && !route.includes("missing")
            ? { body: (await response.text()).slice(0, 450) }
            : {}),
        };
        if (route === "/api/health") {
          const body = await response.json();
          Object.assign(report.routes[route], {
            database: body.database,
            applicationStatus: body.status,
          });
        }
      } catch (error) {
        report.routes[route] = {
          blocked: String(error.message).split("\n")[0],
        };
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(
    `audit/evidence/2026-11-25-${engine}.json`,
    JSON.stringify(report, null, 2),
  );
}
