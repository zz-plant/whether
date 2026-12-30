import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import RootLayout from "../../app/layout";
import PrivacyPage from "../../app/privacy/page";
import sitemap from "../../app/sitemap";
import { siteUrl } from "../../lib/siteUrl";
import { STORAGE_KEYS } from "../../lib/storage/keys";
import { TELEMETRY_STREAMS } from "../../lib/telemetry/analyticsEngine";
import { attributesOf, countOf } from "../fixtures/htmlQuery";
import { mountRouter, renderToHtml } from "../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

/**
 * The privacy page has to stay an inventory, not a document.
 *
 * There was no privacy page at all: the footer carried Terms and an Acceptable
 * Use Policy, and every use of the word "data" in both means *market* data —
 * while the product stores subscriber addresses with verification tokens, a
 * per-browser identifier the server reads back, two cookies, nine browser
 * storage keys, and eight telemetry streams. A reader had nowhere to check any of it.
 *
 * Prose goes stale silently, which is the failure this guards. Each storage key
 * and each stream is claimed below by the section that accounts for it, so
 * adding one without deciding what the page says about it fails here. The
 * registry is deliberately hand-written: the point is that a person looked at
 * the new key and said where it belongs.
 */

/** Every `STORAGE_KEYS` entry, against the section of /privacy that covers it. */
const STORAGE_KEY_SECTIONS: Record<keyof typeof STORAGE_KEYS, string> = {
  theme: "2.3 — stays in the browser, never sent",
  homeOrientationDismissed: "2.3 — stays in the browser, never sent",
  reviewedRecordDates: "2.3 — stays in the browser, never sent",
  operatorProfile: "2.3 — stays in the browser, never sent",
  operatorWorkflowLastPath: "2.3 — stays in the browser, never sent",
  lastSeenCall: "2.3 — stays in the browser, never sent",
  measurementOff: "5 — the reader's choice to send no 2.5 measurement from this browser",
  landing: "2.5 — the page template this tab landed on, so the landing is counted once",
  scriptReloads: "2.3 — stays in the browser, never sent",
  trackedDecisions: "2.3 — stays in the browser, never sent",
  thresholdDraft: "2.3 — stays in the browser, never sent",
  thresholdAudit: "2.3 — stays in the browser, never sent",
  askRecent: "2.3 — stays in the browser, never sent",
  agentFeedback: "2.3 — stays in the browser, never sent",
};

/** Every `TELEMETRY_STREAMS` entry, against the section of /privacy that covers it. */
const TELEMETRY_STREAM_SECTIONS: Record<(typeof TELEMETRY_STREAMS)[number], string> = {
  "agent-tool": "2.5",
  "web-vitals": "2.5 — how fast a page loaded",
  "operator-workflow": "2.5 — which route was moved to from which",
  activation: "2.5 — funnel steps",
  "content-measurement": "2.5 — coarse acquisition bucket",
  search: "2.5 — the shape of a search, never its text",
  "dead-click": "2.5 — a click that did nothing: the page, the section and the kind of element",
  landing: "2.5 — the kind of page a visit arrived on, its arrival bucket, and whether a second page followed",
  /* Worker-authored. No browser writes these and no reader appears in them, but
     they are listed so the census covers the whole union rather than the part
     that happens to be browser-facing. */
  "ingest-pipeline": "not reader data — the scheduled pipeline's own success and duration",
  "cron-step": "not reader data — scheduled run history, published on /trust",
  retrieval: "2.5 — a public taxonomy page fetch, by actor class and verified-provider flag, never the prompt or raw IP",
  feedback: "2.5 — useful / not useful and a reason, never the question text",
};

const renderPrivacyPage = () => renderToStaticMarkup(<PrivacyPage />);

describe("privacy policy", () => {
  it("accounts for every client storage key", () => {
    assert.deepEqual(
      Object.keys(STORAGE_KEYS).sort((a, b) => a.localeCompare(b)),
      Object.keys(STORAGE_KEY_SECTIONS).sort((a, b) => a.localeCompare(b)),
      "a client storage key was added or removed without saying what /privacy tells a reader about it",
    );
  });

  it("accounts for every telemetry stream", () => {
    assert.deepEqual(
      [...TELEMETRY_STREAMS].sort((a, b) => a.localeCompare(b)),
      Object.keys(TELEMETRY_STREAM_SECTIONS).sort((a, b) => a.localeCompare(b)),
      "a telemetry stream was added or removed without saying what /privacy tells a reader about it",
    );
  });

  it("states the things a reader came to check", () => {
    const html = renderPrivacyPage();

    // Each of these is a claim the code makes true elsewhere; the page is where
    // a reader can see it without reading the code.
    assert.match(html, /No third-party analytics/i);
    assert.match(html, /unsubscribe/i);
    assert.match(html, /Cloudflare/);
    assert.match(html, /no IP address/i);
    assert.match(html, /never sent/i);
    // Whether sells nothing, so no payment record exists to describe.
    assert.doesNotMatch(html, /Stripe|payment/i);
  });

  /*
   * /search writes the query to its own address with `router.replace`, which asks
   * the server for that address, and its filter links prefetch theirs on every
   * keystroke. Every request is logged. The page said the
   * text "is never sent" until 2026-12-22, when only the measurement leaves it out.
   */
  it("says the search page sends the words typed there", async () => {
    const results = await readFile("app/search/searchResults.tsx", "utf8");
    assert.match(results, /params\.set\("q", settledQuery\)[\s\S]*router\.replace\(/, "/search no longer puts the query in its address: update /privacy");

    const html = renderPrivacyPage();
    assert.doesNotMatch(html, /search box is never sent/i);
    assert.match(html, /search page does send your words to\s+this site as you type, in page addresses/i);
    assert.match(html, /request logs described in\s+2\.6/i);
  });

  /*
   * The service worker keeps copies of pages on the device. It holds no storage
   * key and writes no telemetry stream, so neither census above can see it —
   * which is precisely how a page that is meant to be an inventory stops being
   * one. It is claimed here instead.
   */
  it("accounts for the pages the service worker keeps on the device", () => {
    const html = renderPrivacyPage();
    assert.match(html, /offline/i, "the app caches pages for offline reading and the page must say so");
    assert.match(html, /copy of what this site already sent you/i);
  });

  /*
   * Browser notifications and the server-side decision record were removed on
   * 2026-11-15 (#1833), and the page went on describing both as live until
   * 2026-12-30. Their KV records were written without an expiry and nothing
   * deletes them, so the page says what happens to any that remain. Drop that
   * line once the `push:subscription:`, `dm:` and `df:` keys are known to be gone.
   */
  it("describes notifications and recorded decisions only as things that ended", () => {
    const html = renderPrivacyPage();
    assert.doesNotMatch(html, /2\.5b|Browser notifications, if you turn them on/i);
    assert.doesNotMatch(html, /Saved decisions are kept/i);
    assert.match(html, /Until November 15, 2026, this site could also store\s+decisions you recorded and a browser notification subscription/);
    assert.match(html, /any that remain are kept until we delete them/);
  });

  it("tells a reader how to leave and how to ask", () => {
    const html = renderPrivacyPage();
    assert.match(html, /mailto:/, "no address for a deletion request");
    assert.match(html, /clearing site data/i, "no way to clear what the browser holds");
    assert.match(html, /Turn off measurement/, "no way to stop this browser sending usage measurement");
  });

  it("carries its own effective date, not the one the first two legal pages shipped with", () => {
    const html = renderPrivacyPage();
    assert.match(html, /Effective Date: 12\/30\/2026/);
    assert.doesNotMatch(html, /Effective Date: 2\/23\/2026/);
  });

  it("is reachable from the footer on every page", async () => {
    // A policy nobody can find is the state this replaced, one document along.
    const page = await renderToHtml(RootLayout({ children: null }));
    assert.equal(countOf(page, 'footer a[href="/privacy"]'), 1, "the footer does not link the privacy page");
  });

  it("is in the sitemap beside the other legal pages", async () => {
    const urls = (await sitemap({ programmaticEligible: true })).map((entry) => entry.url);
    for (const path of ["/privacy", "/terms-of-service", "/acceptable-use-policy"]) assert.ok(urls.includes(`${siteUrl}${path}`), path);
  });

  /*
   * The page says there is no third-party analytics, tag manager, ad network or
   * social pixel, and that fonts are served from this site. That is true today
   * and is the kind of thing a single added <script> makes false, so it is
   * checked rather than asserted.
   */
  it("does not claim an absence the app contradicts", async () => {
    const page = await renderToHtml(RootLayout({ children: null }));
    const loaded = [
      ...attributesOf(page, "script[src], img[src], iframe[src]", "src"),
      ...attributesOf(page, 'link[rel="stylesheet"], link[rel="preload"], link[rel="preconnect"]', "href"),
    ];
    assert.deepEqual(loaded.filter((address) => !address.startsWith("/") || address.startsWith("//")), [], "/privacy claims no third-party trackers");
    for (const vendor of ["googletagmanager", "google-analytics", "connect.facebook.net", "cdn.segment.com"]) {
      assert.ok(!page.includes(vendor), `/privacy claims no third-party trackers, but the layout loads ${vendor}`);
    }
    const fonts = await readFile("app/styles/fonts.css", "utf8");
    assert.doesNotMatch(
      fonts,
      /@import\s+url\(["']?https:\/\/fonts\.googleapis\.com/,
      "/privacy claims fonts are self-hosted",
    );
  });
});
