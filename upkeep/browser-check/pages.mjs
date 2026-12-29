/**
 * What both browser checks look at, and what counts as broken. The container
 * runs it in WebKit through Playwright, the Mac in Safari through safaridriver,
 * so the probe is one plain function that either can send into the page.
 */

export const SITE = "https://whether.work";

/** One page of each kind a reader lands on; a break in a shared piece shows on one of them. */
export const PAGES = ["/", "/signals", "/share", "/history", "/resources", "/companies", "/operate", "/privacy"];

/** The page whose light/dark button is pressed, at computer width where it is always on show. */
export const PRESS_ON = "/";

export const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "computer", width: 1280, height: 800 },
];

/** Runs inside the page. Must not close over anything here. */
export function probePage() {
  const root = document.documentElement;
  const heading = document.querySelector("h1");
  const box = heading ? heading.getBoundingClientRect() : null;
  const visit = performance.getEntriesByType("navigation")[0];
  return {
    path: location.pathname,
    status: (visit && visit.responseStatus) || 0,
    heading: heading ? (heading.textContent || "").trim().slice(0, 80) : "",
    headingShown: Boolean(box && box.width > 0 && box.height > 0),
    // A color every page's stylesheet defines. A stylesheet that failed to load still counts as attached.
    styled: getComputedStyle(root).getPropertyValue("--app-text-secondary").trim() !== "",
    sideways: Math.max(0, root.scrollWidth - root.clientWidth),
    brokenImages: Array.from(document.images).filter((image) => image.complete && image.naturalWidth === 0 && image.currentSrc)
      .length,
    theme: root.dataset.theme || "",
    width: root.clientWidth,
  };
}

/** Runs inside the page: presses the light/dark button, which only works once the page's scripts have started. */
export function pressTheme() {
  const button = Array.from(document.querySelectorAll('button[aria-label^="Switch to"]')).find(
    (candidate) => candidate.getClientRects().length > 0,
  );
  if (!button) return "missing";
  button.click();
  return "pressed";
}

/**
 * @param {ReturnType<typeof probePage> | null} probe
 * @param {string[]} [scriptErrors] only Playwright can hear these; safaridriver has no console
 * @returns {string[]} what a reader would notice, in plain words; empty when the page is fine
 */
export function judgePage(probe, scriptErrors = []) {
  if (!probe) return ["did not load"];
  // A browser that does not say leaves this 0, and the heading has to answer instead.
  if (probe.status !== 0 && probe.status !== 200) return [`answered ${probe.status}`];
  const problems = [];
  if (!probe.heading || !probe.headingShown) problems.push("has no visible heading");
  if (!probe.styled) problems.push("lost its styling");
  // A pixel of rounding is not a scrollbar.
  if (probe.sideways > 1) problems.push(`scrolls sideways by ${probe.sideways}px`);
  if (probe.brokenImages > 0) problems.push(`${probe.brokenImages} image${probe.brokenImages === 1 ? "" : "s"} did not load`);
  if (scriptErrors.length > 0) problems.push(`script error: ${scriptErrors[0].slice(0, 160)}`);
  return problems;
}

/** Half a CPU took three to seven seconds to start the home page's scripts (2026-12-29). Past this, a reader has given up. */
const ANSWER_WITHIN_MS = 15_000;
const BETWEEN_PRESSES_MS = 1_000;

/**
 * Presses the light/dark button until the page changes. A press before the page's scripts have
 * started is lost, and a slow machine gets there late, so one unanswered press proves nothing.
 * @param {{ press: () => Promise<string>, readTheme: () => Promise<string>, pause: (ms: number) => Promise<unknown> }} page
 * @returns {Promise<string | null>} what a reader would notice, or null when the button works
 */
export async function tryThemeButton({ press, readTheme, pause }) {
  const before = await readTheme();
  let pressed = "missing";
  for (let waited = 0; waited < ANSWER_WITHIN_MS; waited += BETWEEN_PRESSES_MS) {
    pressed = await press();
    await pause(BETWEEN_PRESSES_MS);
    if ((await readTheme()) !== before) return null;
  }
  return pressed === "pressed" ? "has a light/dark button that does nothing when pressed" : "has no light/dark button";
}

/**
 * The report either check leaves for the site to read (lib/delivery/browserChecks.ts).
 * @param {{ browser: string, startedAt: Date, checked: number, problems: { page: string, size: string, what: string }[], error?: string }} run
 */
export function buildReport({ browser, startedAt, checked, problems, error }) {
  return {
    version: 1,
    browser,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    checked,
    problems: problems.slice(0, 40),
    ...(error ? { error: error.slice(0, 300) } : {}),
  };
}
