/** Opens the site's main pages in WebKit, the engine Safari is built on. */
import { webkit } from "playwright-core";
import { PAGES, PRESS_ON, SITE, SIZES, buildReport, judgePage, pressTheme, probePage, tryThemeButton } from "../pages.mjs";

const PAGE_TIMEOUT_MS = 30_000;

/** A dropped connection is not a broken page, so each page gets a second try before it counts. */
async function openPage(context, url) {
  for (let attempt = 1; ; attempt += 1) {
    const page = await context.newPage();
    const scriptErrors = [];
    page.on("pageerror", (error) => scriptErrors.push(error.message));
    try {
      const response = await page.goto(url, { waitUntil: "load", timeout: PAGE_TIMEOUT_MS });
      const status = response?.status();
      if (status !== undefined && status >= 500 && attempt === 1) throw new Error(`answered ${status}`);
      return { page, scriptErrors };
    } catch (error) {
      await page.close();
      if (attempt === 2) throw error;
    }
  }
}

export async function checkSite({ site = SITE, ignoreHTTPSErrors = false } = {}) {
  const startedAt = new Date();
  const problems = [];
  let checked = 0;
  const browser = await webkit.launch();
  const name = `WebKit ${browser.version()}`;
  try {
    for (const size of SIZES) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        isMobile: size.name === "phone",
        hasTouch: size.name === "phone",
        ignoreHTTPSErrors,
      });
      for (const path of PAGES) {
        checked += 1;
        const add = (what) => problems.push({ page: path, size: size.name, what });
        try {
          const { page, scriptErrors } = await openPage(context, new URL(path, site).href);
          await page.waitForTimeout(500);
          const probe = await page.evaluate(probePage);
          judgePage(probe, scriptErrors).forEach(add);
          if (path === PRESS_ON && size.name === "computer") {
            const problem = await tryThemeButton({
              press: () => page.evaluate(pressTheme),
              readTheme: async () => (await page.evaluate(probePage)).theme,
              pause: (ms) => page.waitForTimeout(ms),
            });
            if (problem) add(problem);
          }
          await page.close();
        } catch (error) {
          add(`did not load: ${error instanceof Error ? error.message.split("\n")[0].slice(0, 160) : "unknown error"}`);
          // With the home page out of reach the site is down, and seven more waits would say no more.
          if (path === PAGES[0]) break;
        }
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  return buildReport({ browser: name, startedAt, checked, problems });
}
