/**
 * Opens the site's main pages in Safari itself, through the `safaridriver` every Mac ships with.
 * A real Safari cannot be made as narrow as a phone, so the phone is an iPhone simulator, used
 * only where Xcode has already installed one.
 */
import { execFile, spawn } from "node:child_process";
import { createServer } from "node:net";
import { promisify } from "node:util";
import { PAGES, PRESS_ON, SITE, SIZES, judgePage, pressTheme, probePage, tryThemeButton } from "../pages.mjs";

const run = promisify(execFile);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const COMPUTER = SIZES.find(({ name }) => name === "computer");

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** One WebDriver command. The driver's own message says what is wrong, so it is passed on. */
const command = async (base, method, path, body) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(90_000),
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(value?.message?.split("\n")[0] || `safaridriver answered ${response.status}`);
  return value;
};

const visitAll = async ({ base, site, capabilities, size }) => {
  const session = await command(base, "POST", "/session", { capabilities: { alwaysMatch: capabilities } });
  const at = `/session/${session.sessionId}`;
  const evaluate = (probe) => command(base, "POST", `${at}/execute/sync`, { script: `return (${probe.toString()})();`, args: [] });
  const problems = [];
  let checked = 0;
  try {
    await command(base, "POST", `${at}/timeouts`, { pageLoad: 30_000, script: 10_000 });
    if (size === "computer") await command(base, "POST", `${at}/window/rect`, { width: COMPUTER.width, height: COMPUTER.height });
    for (const page of PAGES) {
      checked += 1;
      const add = (what) => problems.push({ page, size, what });
      try {
        const url = new URL(page, site).href;
        // A dropped connection is not a broken page, so it gets a second try.
        await command(base, "POST", `${at}/url`, { url }).catch(() => command(base, "POST", `${at}/url`, { url }));
        await pause(500);
        const probe = await evaluate(probePage);
        // Safari shows its own page when it cannot reach a site, and that page has a heading too.
        const arrived = probe?.path === page;
        judgePage(arrived ? probe : null).forEach(add);
        if (arrived && page === PRESS_ON && size === "computer") {
          const problem = await tryThemeButton({
            press: () => evaluate(pressTheme),
            readTheme: async () => (await evaluate(probePage)).theme,
            pause,
          });
          if (problem) add(problem);
        }
      } catch (error) {
        add(`did not load: ${error instanceof Error ? error.message.slice(0, 160) : "unknown error"}`);
        // With the home page out of reach the site is down, and seven more waits would say no more.
        if (page === PAGES[0]) break;
      }
    }
  } finally {
    await command(base, "DELETE", at).catch(() => {});
  }
  const name = size === "phone" ? "an iPhone simulator" : `Safari ${session.capabilities?.browserVersion ?? ""}`.trim();
  return { name, checked, problems };
};

/** Whether Xcode has an iPhone simulator to open. False on a Mac without Xcode. */
const hasPhone = async () => {
  try {
    const { stdout } = await run("/usr/bin/xcrun", ["simctl", "list", "devices", "available"], { timeout: 30_000 });
    return stdout.includes("iPhone");
  } catch {
    return false;
  }
};

export async function checkInSafari({ site = SITE, driver = "/usr/bin/safaridriver", withPhone } = {}) {
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const child = spawn(driver, ["-p", String(port)], { stdio: "ignore" });
  const gone = new Promise((_, reject) => child.once("error", () => reject(new Error("safaridriver is missing from this Mac."))));
  gone.catch(() => {});
  try {
    const ready = async () => {
      for (let attempt = 0; attempt < 50; attempt += 1) {
        if (await command(base, "GET", "/status").then(() => true, () => false)) return;
        await pause(200);
      }
      throw new Error("safaridriver did not start.");
    };
    await Promise.race([ready(), gone]);
    const visits = [await visitAll({ base, site, capabilities: { browserName: "safari" }, size: "computer" })];
    if (withPhone ?? (await hasPhone())) {
      const phone = { browserName: "safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceType": "iPhone" };
      visits.push(await visitAll({ base, site, capabilities: phone, size: "phone" }));
    }
    return {
      browser: visits.map(({ name }) => name).join(" and "),
      checked: visits.reduce((sum, { checked }) => sum + checked, 0),
      problems: visits.flatMap(({ problems }) => problems),
    };
  } finally {
    child.kill();
  }
}
