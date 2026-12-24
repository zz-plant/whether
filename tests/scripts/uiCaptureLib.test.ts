import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { formatIsoWeekSlug, getIsoWeekInfo } from "../../lib/isoWeek";
import { captureStorageSeeds, isoWeekSlug } from "../../scripts/ui-capture.config.ts";
import {
  buildCaptureGalleryHtml,
  captureFileName,
  parseCaptureBrowser,
  parseCaptureOptions,
  parseCaptureTheme,
  parseCaptureVisitor,
  probeBaseUrl,
  probeHtmlAssetIntegrity,
  resolveCaptureTargets,
  waitForCaptureReady,
} from "../../scripts/ui-capture.lib.ts";

describe("ui capture helpers", () => {
  it("captures dark by default and light on request, keeping the two sets apart on disk", () => {
    assert.equal(parseCaptureTheme([]), "dark");
    assert.equal(parseCaptureTheme(["--theme", "light"]), "light");
    assert.throws(() => parseCaptureTheme(["--theme", "sepia"]), /--theme/);
    assert.equal(parseCaptureOptions(["--theme", "light"]).theme, "light");
    assert.equal(captureFileName("home-mobile"), "home-mobile.png");
    assert.equal(captureFileName("home-mobile", "light"), "home-mobile-light.png");
  });

  it("captures a first visit by default and a returning reader on request, in files of their own", () => {
    assert.equal(parseCaptureVisitor([]), "first");
    assert.equal(parseCaptureVisitor(["--visitor", "returning"]), "returning");
    assert.throws(() => parseCaptureVisitor(["--visitor", "lapsed"]), /--visitor/);
    assert.equal(parseCaptureOptions(["--visitor", "returning"]).visitor, "returning");
    assert.equal(captureFileName("home-mobile", "dark", "returning"), "home-mobile-returning.png");
    assert.equal(captureFileName("home-mobile", "light", "returning"), "home-mobile-returning-light.png");
  });

  it("captures in Chromium by default and in Safari's engine on request, in files of their own", () => {
    assert.equal(parseCaptureBrowser([]), "chromium");
    assert.equal(parseCaptureOptions(["--browser", "webkit"]).browser, "webkit");
    assert.throws(() => parseCaptureBrowser(["--browser", "firefox"]), /--browser/);
    assert.equal(captureFileName("home-mobile", "light", "returning", "webkit"), "home-mobile-returning-light-webkit.png");
  });

  /*
   * The capture seeds the week this browser "last saw" as a slug, and the app compares it
   * with its own. The config re-implements lib/isoWeek.ts because a Node script cannot
   * import it, so the two are held to one answer — including the weeks that belong to
   * the neighbouring year.
   */
  it("derives the same ISO week slug as lib/isoWeek.ts", () => {
    const dates = [
      "2020-12-31", "2021-01-01", "2021-01-03", "2021-01-04", "2024-12-30", "2025-12-29",
      "2026-01-01", "2026-06-15", "2026-10-06", "2026-12-31", "2027-01-03", "2027-01-04",
    ].map((day) => new Date(`${day}T12:00:00Z`));
    for (let offset = 0; offset < 400; offset += 1) dates.push(new Date(Date.UTC(2026, 0, 1 + offset)));

    for (const date of dates) {
      assert.equal(isoWeekSlug(date), formatIsoWeekSlug(getIsoWeekInfo(date)), date.toISOString());
    }
  });

  it("seeds the theme, then the returning visitor's last week", () => {
    const now = Date.UTC(2026, 9, 6, 12);
    /* Always the theme (2026-11-10): with no stored choice the page follows the device
       setting, which is the capture browser's. */
    assert.deepEqual(captureStorageSeeds({ theme: "dark", visitor: "first", now }), [["whether-theme", "dark"]]);
    assert.deepEqual(captureStorageSeeds({ theme: "light", visitor: "returning", now }), [
      ["whether-theme", "light"],
      ["whether.activation.lastWeek", "2026-w40"],
    ]);
  });

  it("keeps the full configured capture set when no filters are provided", () => {
    const targets = resolveCaptureTargets();

    assert.ok(targets.length >= 4);
    assert.ok(targets.some((target: { id: string }) => target.id === "home-mobile"));
    assert.ok(targets.some((target: { id: string }) => target.id === "home-desktop"));
  });

  it("filters capture targets by requested id", () => {
    const targets = resolveCaptureTargets(["home-mobile"]);

    assert.deepEqual(targets.map((target: { id: string }) => target.id), ["home-mobile"]);
  });

  it("waits for streamed capture readiness on the homepage brief before screenshots", async () => {
    const calls: Array<{ selector: string; timeout: number }> = [];
    const page = {
      waitForSelector: async (selector: string, options: { timeout: number }) => {
        calls.push({ selector, timeout: options.timeout });
      },
    };

    const waited = await waitForCaptureReady(page, {
      id: "home-brief",
      label: "Home brief",
      path: "/?screenshot=1",
      viewport: { width: 1440, height: 1000 },
    });

    assert.equal(waited, true);
    assert.deepEqual(calls, [{ selector: "#share-ready-artifact", timeout: 15000 }]);
  });

  it("does not add streamed readiness waits to non-streamed captures", async () => {
    const page = {
      waitForSelector: async () => {
        throw new Error("unexpected streamed wait");
      },
    };

    const waited = await waitForCaptureReady(page, {
      id: "trust-desktop",
      label: "Trust / desktop",
      path: "/trust",
      viewport: { width: 1600, height: 1400 },
    });

    assert.equal(waited, false);
  });

  it("renders a gallery page with route and image references for each capture", () => {
    const html = buildCaptureGalleryHtml({
      baseUrl: "http://127.0.0.1:3000",
      generatedAt: "2026-03-31T12:00:00.000Z",
      captures: [
        {
          id: "operator-brief-mobile",
          label: "Operator brief / mobile compact",
          path: "/mockups/operator-brief?viewport=mobile&density=compact",
          viewport: { width: 430, height: 932 },
          fullPage: true,
          theme: "dark",
          visitor: "first",
          outputPath: "/tmp/operator-brief-mobile.png",
          outputFileName: "operator-brief-mobile.png",
          url: "http://127.0.0.1:3000/mockups/operator-brief?viewport=mobile&density=compact",
        },
      ],
    });

    assert.match(html, /Whether UI Capture Gallery/);
    assert.match(html, /operator-brief-mobile/);
    assert.match(html, /operator-brief-mobile\.png/);
    assert.match(html, /mockups\/operator-brief\?viewport=mobile&amp;density=compact/);
  });

  it("accepts dev HTML that references source files instead of hashed assets", async () => {
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === "http://127.0.0.1:3000/") {
        return new Response(
          '<!doctype html><html><head><link rel="stylesheet" href="/app/globals.css" /><link rel="modulepreload" href="/@id/__x00__virtual:vite-rsc/entry-browser" /></head></html>',
          { status: 200 },
        );
      }

      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    try {
      const probe = await probeHtmlAssetIntegrity("http://127.0.0.1:3000");

      assert.equal(probe.ok, true);
      assert.deepEqual(probe.assetUrls, []);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("flags homepage HTML that references missing hashed assets", async () => {
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? "GET";

      if (url === "http://127.0.0.1:3000/") {
        return new Response(
          '<!doctype html><html><head><link rel="stylesheet" href="/assets/index-stale.css" /><link rel="modulepreload" href="/assets/index-stale.js" /></head></html>',
          { status: 200 },
        );
      }

      if (url === "http://127.0.0.1:3000/assets/index-stale.css" && method === "HEAD") {
        return new Response("", { status: 404 });
      }

      if (url === "http://127.0.0.1:3000/assets/index-stale.js" && method === "HEAD") {
        return new Response("", { status: 404 });
      }

      throw new Error(`Unexpected fetch: ${method} ${url}`);
    }) as typeof fetch;

    try {
      const probe = await probeHtmlAssetIntegrity("http://127.0.0.1:3000");

      assert.equal(probe.ok, false);
      assert.match(probe.error ?? "", /missing assets/i);
      assert.deepEqual(probe.failingAssets, [
        "/assets/index-stale.css (404)",
        "/assets/index-stale.js (404)",
      ]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("treats a healthcheck-only server with broken assets as unreachable for UI capture", async () => {
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? "GET";

      if (url === "http://127.0.0.1:3000/api/health") {
        return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      }

      if (url === "http://127.0.0.1:3000/") {
        return new Response(
          '<!doctype html><html><head><link rel="stylesheet" href="/assets/index-stale.css" /></head></html>',
          { status: 200 },
        );
      }

      if (url === "http://127.0.0.1:3000/assets/index-stale.css" && method === "HEAD") {
        return new Response("", { status: 404 });
      }

      throw new Error(`Unexpected fetch: ${method} ${url}`);
    }) as typeof fetch;

    try {
      const probe = await probeBaseUrl("http://127.0.0.1:3000");

      assert.equal(probe.ok, false);
      assert.match(probe.error ?? "", /missing assets/i);
      assert.equal(probe.status, 200);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("allows UI capture when the homepage is coherent even if the health endpoint times out", async () => {
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

      if (url === "http://127.0.0.1:3000/api/health") {
        throw new Error("timed out");
      }

      if (url === "http://127.0.0.1:3000/") {
        return new Response(
          '<!doctype html><html><head><link rel="stylesheet" href="/app/globals.css" /></head></html>',
          { status: 200 },
        );
      }

      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    try {
      const probe = await probeBaseUrl("http://127.0.0.1:3000");

      assert.equal(probe.ok, true);
      assert.equal(probe.healthError, "timed out");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
