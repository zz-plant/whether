import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium, webkit, type Browser } from "@playwright/test";
import {
  captureStorageSeeds,
  galleryTitle,
  healthPath,
  streamedContentReadySelectors,
  uiCaptureTargets,
  type UiCaptureTarget,
} from "./ui-capture.config.ts";

/*
 * The capture mechanism. What it captures in this app — the targets, which routes stream,
 * which localStorage keys pick a theme or a returning visitor, the health route, the
 * gallery's title — is scripts/ui-capture.config.ts.
 */
export const DEFAULT_UI_CAPTURE_BASE_URL =
  process.env.UI_CAPTURE_BASE_URL ?? "http://127.0.0.1:3000";
export const DEFAULT_UI_CAPTURE_OUT_DIR = "artifacts/ui";
const HTML_ASSET_PATTERN = /<(?:link|script)\b[^>]+(?:href|src)="([^"]+)"/gi;
const STREAMED_CONTENT_READY_TIMEOUT_MS = 15000;

export const readArgValue = (args: string[], flag: string, fallback: string): string => {
  const index = args.indexOf(flag);
  if (index === -1) return fallback;
  const value = args[index + 1];
  return value && !value.startsWith("--") ? value : fallback;
};

export const hasFlag = (args: string[], flag: string): boolean => args.includes(flag);

const parseOnlyIds = (value: string): string[] =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export const resolveCaptureTargets = (onlyIds: string[] = []): UiCaptureTarget[] => {
  if (onlyIds.length === 0) {
    return [...uiCaptureTargets];
  }

  return uiCaptureTargets.filter((target) => onlyIds.includes(target.id));
};

export const listCaptureTargets = (): string[] =>
  uiCaptureTargets.map((target) => `${target.id}\t${target.label}\t${target.path}`);

export type CaptureTheme = "dark" | "light";
export type CaptureVisitor = "first" | "returning";

const isCaptureTheme = (value: string): value is CaptureTheme => value === "dark" || value === "light";
const isCaptureVisitor = (value: string): value is CaptureVisitor => value === "first" || value === "returning";

/**
 * `--theme light` captures the light theme. The app reads its theme from
 * localStorage in a bootstrap script that runs before first paint
 * (`buildThemeBootstrapScript` in app/layout.tsx), so the capture seeds the
 * same key from an init script and the page renders light from the first
 * frame — no toggle click, no flash of the dark shell in the PNG. Files land
 * as `<id>-light.png` so a light set can sit beside the dark one it is
 * compared against. Until 2026-09-15 the harness could not capture light at
 * all, which is how the light theme shipped contrast bugs nobody saw.
 */
export const parseCaptureTheme = (args: string[]): CaptureTheme => {
  const theme = readArgValue(args, "--theme", "dark");
  if (!isCaptureTheme(theme)) {
    throw new Error(`\`--theme\` must be one of dark, light; got "${theme}".`);
  }
  return theme;
};

/**
 * `--visitor returning` captures the page a reader sees on their second
 * visit. The homepage has one order for every reader since 2026-10-09; the
 * layout hides only the conditions legend for a browser that has stored a week
 * (`activationLastWeekStorageKey` in lib/activationFunnel.ts). The capture
 * seeds last week's slug, the gap of a weekly returner.
 */
export const parseCaptureVisitor = (args: string[]): CaptureVisitor => {
  const visitor = readArgValue(args, "--visitor", "first");
  if (!isCaptureVisitor(visitor)) {
    throw new Error(`\`--visitor\` must be one of first, returning; got "${visitor}".`);
  }
  return visitor;
};

/**
 * `--browser webkit` renders in the engine under Safari and every iPhone browser. Some of what
 * this site draws with (canvas, `backdrop-filter`, sticky positions, scroll timelines) is where
 * the two engines differ, and until 2026-12-24 a capture could only be Chromium. It is Playwright's
 * WebKit on this machine, so it can miss what belongs to Safari itself: Apple's fonts and the
 * iPhone's moving address bar.
 */
export type CaptureBrowser = "chromium" | "webkit";

const isCaptureBrowser = (value: string): value is CaptureBrowser => value === "chromium" || value === "webkit";

export const parseCaptureBrowser = (args: string[]): CaptureBrowser => {
  const browser = readArgValue(args, "--browser", "chromium");
  if (!isCaptureBrowser(browser)) {
    throw new Error(`\`--browser\` must be one of chromium, webkit; got "${browser}".`);
  }
  return browser;
};

export const parseCaptureOptions = (args: string[]): {
  args: string[];
  baseUrl: string;
  outDir: string;
  onlyIds: string[];
  theme: CaptureTheme;
  visitor: CaptureVisitor;
  browser: CaptureBrowser;
  targets: UiCaptureTarget[];
} => {
  const onlyIds = parseOnlyIds(readArgValue(args, "--only", ""));

  return {
    args,
    baseUrl: readArgValue(args, "--base-url", DEFAULT_UI_CAPTURE_BASE_URL),
    outDir: readArgValue(args, "--out-dir", DEFAULT_UI_CAPTURE_OUT_DIR),
    onlyIds,
    theme: parseCaptureTheme(args),
    visitor: parseCaptureVisitor(args),
    browser: parseCaptureBrowser(args),
    targets: resolveCaptureTargets(onlyIds),
  };
};

const isReachableStatus = (status: number): boolean => status === 200 || status === 503;

const extractPageAssetUrls = (html: string, baseUrl: string): string[] => {
  const assetUrls = new Set<string>();

  for (const match of html.matchAll(HTML_ASSET_PATTERN)) {
    const rawUrl = match[1];
    if (!rawUrl) continue;

    try {
      const resolvedUrl = new URL(rawUrl, baseUrl);
      if (resolvedUrl.pathname.startsWith("/assets/")) {
        assetUrls.add(resolvedUrl.toString());
      }
    } catch {
      continue;
    }
  }

  return [...assetUrls];
};

const probeAssetUrl = async (assetUrl: string): Promise<{ ok: boolean; status?: number; error?: string }> => {
  const fallbackFetch = async () => fetch(assetUrl, {
    method: "GET",
    signal: AbortSignal.timeout(2500),
  });

  try {
    const response = await fetch(assetUrl, {
      method: "HEAD",
      signal: AbortSignal.timeout(2500),
    });

    if (response.status === 405 || response.status === 501) {
      const fallbackResponse = await fallbackFetch();
      return {
        ok: fallbackResponse.ok,
        status: fallbackResponse.status,
      };
    }

    return {
      ok: response.ok,
      status: response.status,
    };
  } catch {
    try {
      const fallbackResponse = await fallbackFetch();
      return {
        ok: fallbackResponse.ok,
        status: fallbackResponse.status,
      };
    } catch (fallbackError) {
      return {
        ok: false,
        error: fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
      };
    }
  }
};

export type AssetIntegrityProbe = {
  ok: boolean;
  pageUrl: string;
  assetUrls?: string[];
  failingAssets?: string[];
  error?: string;
};

export const probeHtmlAssetIntegrity = async (baseUrl: string): Promise<AssetIntegrityProbe> => {
  const pageUrl = new URL("/", baseUrl).toString();

  try {
    const response = await fetch(pageUrl, {
      method: "GET",
      headers: { Accept: "text/html" },
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      return {
        ok: false,
        pageUrl,
        error: `${pageUrl} returned ${response.status}`,
      };
    }

    const html = await response.text();
    const assetUrls = extractPageAssetUrls(html, baseUrl);

    if (assetUrls.length === 0) {
      return {
        ok: true,
        pageUrl,
        assetUrls,
      };
    }

    const failingAssets: string[] = [];

    for (const assetUrl of assetUrls.slice(0, 12)) {
      const assetProbe = await probeAssetUrl(assetUrl);
      if (!assetProbe.ok) {
        const pathname = new URL(assetUrl).pathname;
        failingAssets.push(
          assetProbe.error ? `${pathname} (${assetProbe.error})` : `${pathname} (${assetProbe.status ?? "unknown"})`,
        );
      }
    }

    if (failingAssets.length > 0) {
      return {
        ok: false,
        pageUrl,
        assetUrls,
        failingAssets,
        error: `HTML referenced missing assets: ${failingAssets.join(", ")}`,
      };
    }

    return {
      ok: true,
      pageUrl,
      assetUrls,
    };
  } catch (error) {
    return {
      ok: false,
      pageUrl,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};

export type BaseUrlProbe = {
  ok: boolean;
  status?: number;
  healthUrl: string;
  assetProbe: AssetIntegrityProbe;
  error?: string;
  healthError?: string;
};

export const probeBaseUrl = async (baseUrl: string): Promise<BaseUrlProbe> => {
  const healthUrl = new URL(healthPath, baseUrl).toString();
  const assetProbe = await probeHtmlAssetIntegrity(baseUrl);

  let healthStatus: number | undefined;
  let healthError: string | undefined;

  try {
    const response = await fetch(healthUrl, {
      method: "GET",
      signal: AbortSignal.timeout(2500),
    });
    healthStatus = response.status;
  } catch (error) {
    healthError = error instanceof Error ? error.message : String(error);
  }

  const healthOk = healthStatus != null ? isReachableStatus(healthStatus) : false;

  return {
    ok: assetProbe.ok && (healthOk || healthError != null),
    status: healthStatus,
    healthUrl,
    assetProbe,
    error: assetProbe.ok ? undefined : assetProbe.error ?? healthError,
    healthError,
  };
};

export const ensureBaseUrlReachable = async (baseUrl: string): Promise<BaseUrlProbe> => {
  const probe = await probeBaseUrl(baseUrl);

  if (probe.ok) {
    return probe;
  }

  const detail = probe.error
    ? `${probe.healthUrl} failed: ${probe.error}`
    : `${probe.healthUrl} returned ${probe.status}`;
  throw new Error(
    `UI capture could not reach ${baseUrl}. Start the app first or pass --base-url. ${detail}`,
  );
};

// A route whose content streams in after `load` names the element that marks it arrived
// (`streamedContentReadySelectors` in the config); the capture waits for it.
const streamedReadySelector = (targetPath: string): string | null => {
  try {
    return streamedContentReadySelectors.get(new URL(targetPath, "http://capture.local").pathname) ?? null;
  } catch {
    return null;
  }
};

export const waitForCaptureReady = async (
  page: { waitForSelector(selector: string, options: { timeout: number }): Promise<unknown> },
  target: { path: string; readySelector?: string; readyTimeoutMs?: number; [key: string]: unknown },
): Promise<boolean> => {
  const readySelector = target.readySelector ?? streamedReadySelector(target.path);

  if (!readySelector) {
    return false;
  }

  await page.waitForSelector(readySelector, {
    timeout: target.readyTimeoutMs ?? STREAMED_CONTENT_READY_TIMEOUT_MS,
  });
  return true;
};

const LAYOUT_SETTLE_TIMEOUT_MS = 6000;
const LAYOUT_SETTLE_POLL_MS = 150;

/**
 * `load` fires before client hydration, and several routes render different
 * content once hydrated — `/planning` drops to just the active step, which made
 * captures ~2.7x taller than the page any user sees. Wait for the document to
 * stop changing height so the screenshot matches the hydrated layout.
 */
export const waitForLayoutSettled = async (
  page: {
    waitForLoadState(state: "networkidle", options: { timeout: number }): Promise<unknown>;
    evaluate<T>(fn: () => T): Promise<T>;
    waitForTimeout(ms: number): Promise<unknown>;
  },
  timeoutMs = LAYOUT_SETTLE_TIMEOUT_MS,
): Promise<number> => {
  const deadline = Date.now() + timeoutMs;

  try {
    await page.waitForLoadState("networkidle", { timeout: timeoutMs });
  } catch {
    // Long-lived connections mean networkidle may never arrive; the height poll
    // below is the real settle signal.
  }

  let previous = -1;
  let stableReads = 0;
  while (Date.now() < deadline) {
    const height = await page.evaluate(() => document.body.scrollHeight);
    if (height === previous) {
      stableReads += 1;
      if (stableReads >= 2) return height;
    } else {
      stableReads = 0;
      previous = height;
    }
    await page.waitForTimeout(LAYOUT_SETTLE_POLL_MS);
  }
  return previous;
};

/**
 * Playwright resolves a browser build number pinned to its own version. A managed
 * container (Claude Code on the web) ships a Chromium that predates the pinned build
 * and cannot download the matching one, so the default launch fails with "Executable
 * doesn't exist" even though a perfectly usable Chromium is installed.
 *
 * Fall back to that binary rather than failing the capture. Local runs, where the
 * pinned build is present, keep the default resolution and never see this path.
 */
const resolveExecutableOverride = (): string | undefined => {
  const explicit = process.env.WHETHER_CHROMIUM_PATH;
  if (explicit) return existsSync(explicit) ? explicit : undefined;
  const browsersPath = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (!browsersPath) return undefined;
  const candidate = path.join(browsersPath, "chromium");
  return existsSync(candidate) ? candidate : undefined;
};

const launchChromium = async (): Promise<Browser> => {
  try {
    return await chromium.launch();
  } catch (error) {
    const executablePath = resolveExecutableOverride();
    if (!executablePath) throw error;
    console.warn(
      `[ui-capture] pinned Chromium build unavailable; falling back to ${executablePath}`,
    );
    return chromium.launch({ executablePath });
  }
};

/** Starts the engine asked for. A WebKit that is not installed says how to install it, once per machine. */
export const launchCaptureBrowser = async (browser: CaptureBrowser = "chromium"): Promise<Browser> => {
  if (browser === "chromium") return launchChromium();
  try {
    return await webkit.launch();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `WebKit could not start. Install it once with \`bunx playwright install webkit\` (on Linux add \`--with-deps\`), then run this again.\n${detail}`,
      { cause: error },
    );
  }
};

const captureVariantSuffix = (
  theme: CaptureTheme = "dark",
  visitor: CaptureVisitor = "first",
  browser: CaptureBrowser = "chromium",
): string =>
  `${visitor === "returning" ? "-returning" : ""}${theme === "light" ? "-light" : ""}${browser === "webkit" ? "-webkit" : ""}`;

export const captureFileName = (
  targetId: string,
  theme: CaptureTheme = "dark",
  visitor: CaptureVisitor = "first",
  browser: CaptureBrowser = "chromium",
): string => `${targetId}${captureVariantSuffix(theme, visitor, browser)}.png`;

/** The first screen of a target, as a phone screenshot would frame it. */
const firstScreenFileName = (
  targetId: string,
  theme: CaptureTheme = "dark",
  visitor: CaptureVisitor = "first",
  browser: CaptureBrowser = "chromium",
): string => captureFileName(`${targetId}-screen`, theme, visitor, browser);

export type CaptureResult = {
  id: string;
  label: string;
  path: string;
  viewport: { width: number; height: number };
  fullPage: boolean;
  theme: CaptureTheme;
  visitor: CaptureVisitor;
  outputPath: string;
  outputFileName: string;
  screenFileName?: string | null;
  url: string;
  consoleErrors?: string[];
};

export const captureTargets = async ({
  baseUrl,
  outDir,
  targets,
  theme = "dark",
  visitor = "first",
  browser: engine = "chromium",
}: {
  baseUrl: string;
  outDir: string;
  targets: UiCaptureTarget[];
  theme?: CaptureTheme;
  visitor?: CaptureVisitor;
  browser?: CaptureBrowser;
}): Promise<CaptureResult[]> => {
  await mkdir(outDir, { recursive: true });

  const browser = await launchCaptureBrowser(engine);
  const captures: CaptureResult[] = [];

  try {
    for (const target of targets) {
      const page = await browser.newPage({
        viewport: target.viewport,
        deviceScaleFactor: target.deviceScaleFactor ?? 1,
      });
      // Seeded from an init script, so the page renders the variant from its first frame.
      for (const seed of captureStorageSeeds({ theme, visitor })) {
        await page.addInitScript(
          ([key, value]) => window.localStorage.setItem(key, value),
          seed,
        );
      }
      const url = new URL(target.path, baseUrl).toString();
      const outputFileName = captureFileName(target.id, theme, visitor, engine);
      const outputPath = path.resolve(process.cwd(), outDir, outputFileName);

      // Collected regardless of whether the caller checks them, so a capture
      // run doubles as UI standard VII's "console is clean" check for free —
      // every render defect this session found lived in this layer and none
      // of it showed up in the logic-heavy test suite.
      const consoleErrors: string[] = [];
      const onConsole = (message: { type(): string; text(): string }) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      };
      const onPageError = (error: Error) => consoleErrors.push(`pageerror: ${error.message}`);
      page.on("console", onConsole);
      page.on("pageerror", onPageError);

      console.log(`Capturing ${target.id} -> ${outputPath}`);
      await page.goto(url, { waitUntil: "load" });
      await waitForCaptureReady(page, target);
      await waitForLayoutSettled(page);
      await page.screenshot({
        path: outputPath,
        fullPage: target.fullPage ?? true,
      });
      let screenFileName: string | null = null;
      if (target.firstScreen) {
        screenFileName = firstScreenFileName(target.id, theme, visitor, engine);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: path.resolve(process.cwd(), outDir, screenFileName),
          fullPage: false,
        });
      }

      page.off("console", onConsole);
      page.off("pageerror", onPageError);
      await page.close();

      captures.push({
        id: target.id,
        label: `${target.label}${visitor === "returning" ? " / returning" : ""}${theme === "light" ? " / light" : ""}${engine === "webkit" ? " / WebKit" : ""}`,
        path: target.path,
        viewport: target.viewport,
        fullPage: target.fullPage ?? true,
        theme,
        visitor,
        outputPath,
        outputFileName,
        screenFileName,
        url,
        consoleErrors,
      });
    }
  } finally {
    await browser.close();
  }

  return captures;
};

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export const buildCaptureGalleryHtml = ({
  baseUrl,
  captures,
  generatedAt,
}: {
  baseUrl: string;
  captures: CaptureResult[];
  generatedAt: string;
}): string => {
  const cards = captures
    .map((capture) => {
      const viewportLabel = `${capture.viewport.width}x${capture.viewport.height}`;

      return `
        <article class="capture-card">
          <div class="capture-meta">
            <p class="capture-eyebrow">${escapeHtml(capture.id)}</p>
            <h2>${escapeHtml(capture.label)}</h2>
            <p><strong>Route:</strong> <code>${escapeHtml(capture.path)}</code></p>
            <p><strong>Viewport:</strong> ${escapeHtml(viewportLabel)}</p>
            <p><strong>URL:</strong> <a href="${escapeHtml(capture.url)}">${escapeHtml(capture.url)}</a></p>
          </div>
          ${
            capture.screenFileName
              ? `<a class="capture-image-link" href="${escapeHtml(capture.screenFileName)}">
            <img src="${escapeHtml(capture.screenFileName)}" alt="${escapeHtml(capture.label)} first screen" loading="lazy" />
          </a>`
              : ""
          }
          <a class="capture-image-link" href="${escapeHtml(capture.outputFileName)}">
            <img src="${escapeHtml(capture.outputFileName)}" alt="${escapeHtml(capture.label)} screenshot" loading="lazy" />
          </a>
        </article>
      `;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(galleryTitle)}</title>
    <style>
      :root {
        color-scheme: dark;
        --bg: #020617;
        --panel: rgba(15, 23, 42, 0.92);
        --panel-border: rgba(148, 163, 184, 0.18);
        --text: #e2e8f0;
        --muted: #94a3b8;
        --accent: #67e8f9;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        min-height: 100vh;
        background:
          radial-gradient(circle at top left, rgba(34, 211, 238, 0.16), transparent 28rem),
          radial-gradient(circle at top right, rgba(251, 191, 36, 0.12), transparent 24rem),
          var(--bg);
        color: var(--text);
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }

      main {
        width: min(1440px, calc(100% - 2rem));
        margin: 0 auto;
        padding: 2rem 0 3rem;
      }

      header {
        margin-bottom: 1.5rem;
        padding: 1.5rem;
        border: 1px solid var(--panel-border);
        border-radius: 1.5rem;
        background: var(--panel);
        backdrop-filter: blur(16px);
      }

      h1, h2, p {
        margin: 0;
      }

      header h1 {
        font-size: clamp(1.8rem, 4vw, 3rem);
      }

      header p + p,
      .capture-meta p + p {
        margin-top: 0.5rem;
      }

      .meta-strip {
        margin-top: 1rem;
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        color: var(--muted);
        font-size: 0.95rem;
      }

      .capture-grid {
        display: grid;
        gap: 1rem;
      }

      .capture-card {
        display: grid;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--panel-border);
        border-radius: 1.5rem;
        background: var(--panel);
      }

      .capture-eyebrow {
        color: var(--accent);
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
      }

      .capture-meta {
        display: grid;
        gap: 0.35rem;
      }

      .capture-meta h2 {
        font-size: 1.25rem;
      }

      .capture-meta strong {
        color: var(--muted);
      }

      code,
      a {
        color: inherit;
      }

      .capture-image-link {
        display: block;
      }

      img {
        display: block;
        width: 100%;
        height: auto;
        border-radius: 1rem;
        border: 1px solid rgba(148, 163, 184, 0.16);
        background: rgba(15, 23, 42, 0.8);
      }
    </style>
  </head>
  <body>
    <main>
      <header>
        <h1>${escapeHtml(galleryTitle)}</h1>
        <div class="meta-strip">
          <span><strong>Base URL:</strong> ${escapeHtml(baseUrl)}</span>
          <span><strong>Captured:</strong> ${escapeHtml(generatedAt)}</span>
          <span><strong>Targets:</strong> ${captures.length}</span>
        </div>
      </header>
      <section class="capture-grid">
        ${cards}
      </section>
    </main>
  </body>
</html>`;
};

export const writeCaptureArtifacts = async ({
  baseUrl,
  outDir,
  captures,
  theme = "dark",
  visitor = "first",
  browser = "chromium",
}: {
  baseUrl: string;
  outDir: string;
  captures: CaptureResult[];
  theme?: CaptureTheme;
  visitor?: CaptureVisitor;
  browser?: CaptureBrowser;
}): Promise<{ manifestPath: string; galleryPath: string; generatedAt: string }> => {
  const suffix = captureVariantSuffix(theme, visitor, browser);
  const manifestPath = path.resolve(process.cwd(), outDir, `manifest${suffix}.json`);
  const galleryPath = path.resolve(process.cwd(), outDir, `index${suffix}.html`);
  const generatedAt = new Date().toISOString();

  await writeFile(
    manifestPath,
    `${JSON.stringify({ baseUrl, generatedAt, theme, visitor, browser, captures }, null, 2)}\n`,
    "utf8",
  );
  await writeFile(
    galleryPath,
    buildCaptureGalleryHtml({ baseUrl, captures, generatedAt }),
    "utf8",
  );

  return { manifestPath, galleryPath, generatedAt };
};
