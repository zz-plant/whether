#!/usr/bin/env node
/**
 * Fails the build when a route does not own exactly one `<main id="main-content">` with one
 * skip link to it, or links to an `#anchor` no audited route renders. Layouts, shells and
 * loading fallbacks all render `<main>` under different conditions, so the assembled page
 * is fetched; every route is audited, and a new dynamic page with no sample URL throws.
 * Bounds and their history: docs/agents/lessons/automation-and-deploy-gate.md.
 *
 * The server is the production worker's Build Output previewed in workerd (the
 * `serve:worker` script, `scripts/serve-worker.mjs`), not `vite dev`: workerd loads the
 * bundle once and then every route renders from it, where vite compiled each route on first
 * fetch — the difference between a ~5s audit and a ~20s one locally, and a cold-container
 * worst case of minutes. It is also the code that actually ships. `WHETHER_ENABLE_MOCKUPS=1`
 * keeps the gated design routes renderable so their coverage does not silently drop out of
 * the audit; the serve script adds it to a copy of the output, never to the output itself.
 *
 * There is nothing to serve until a build has written the Build Output, and the deploy gate
 * runs before any build, so a fresh container has none (under Wrangler, the missing build
 * redirect failed every Workers Builds run after 30a126e0). The audit therefore builds first
 * when the bundle is missing, and also when any bundled source is newer than it — a stale
 * bundle would audit the last build instead of the tree being checked, which `vite dev`
 * could never do.
 *
 * Usage:
 *   node scripts/check-main-content-landmarks.mjs
 *   node scripts/check-main-content-landmarks.mjs --base-url http://127.0.0.1:3000
 *   node scripts/check-main-content-landmarks.mjs --no-dev    # require a running server
 */
import process from "node:process";
import { availableParallelism } from "node:os";
import { spawnSync } from "node:child_process";

import {
  auditMainContentRoutes,
  collectMainContentRouteSamples,
  collectUnresolvedAnchors,
} from "./main-content-landmarks.mjs";
import { isDeployGate } from "./deploy-gate.mjs";
import { missingSmokeMarkers, SMOKE_PAGE_CHECKS } from "./smoke-page-checks.mjs";
import { isLocalHostname, readCheckoutDevServer, withDevServer } from "./dev-server.lib.mjs";
import { isWorkerBundleCurrent } from "./worker-bundle.mjs";

const args = process.argv.slice(2);
const pages = (count) => `${count} ${count === 1 ? "page" : "pages"}`;

/* The worker bundle the audit serves lives in `scripts/worker-bundle.mjs`, which also
   owns the "is it current?" check the production deploy reuses (`--skip-build-if-current`
   in scripts/cloudflare-run.mjs), so both decide on the same bundle the same way. */
const ensureWorkerBundle = () => {
  if (isWorkerBundleCurrent()) return;
  console.log("The worker bundle is missing or older than the sources; building it first.");
  const build = spawnSync(process.execPath, ["scripts/cloudflare-run.mjs", "build"], { stdio: "inherit" });
  if (build.status !== 0) {
    throw new Error("Building the worker bundle for the landmark audit failed; nothing current to serve.");
  }
};

const hasFlag = (flag) => args.includes(flag);

const readArgValue = (flag, fallback) => {
  const index = args.indexOf(flag);
  if (index === -1 || index === args.length - 1) return fallback;
  return args[index + 1];
};

const DEFAULT_BASE_URL = process.env.LANDMARKS_BASE_URL ?? "http://127.0.0.1:3000";
const baseUrl = readArgValue("--base-url", DEFAULT_BASE_URL);
// The deploy gate is a small, cold container; the bounds stay bounds but get room.
const inDeployGate = isDeployGate();
const timeoutMs = Number.parseInt(readArgValue("--timeout-ms", inDeployGate ? "180000" : "90000"), 10);
// Fetches are mostly waiting on the dev server's compile: twice the cores, capped at 8,
// floored at the 4 a two-core container always had (measured 2026-09-03).
const defaultConcurrency = Math.min(8, Math.max(4, availableParallelism() * 2));
const concurrency = Number.parseInt(readArgValue("--concurrency", String(defaultConcurrency)), 10);
// Per route, separate from dev-server readiness. 120s in the gate is measured: a cold
// compile of /share or /trust does not answer inside 60s on a loaded box.
const routeTimeoutMs = Number.parseInt(readArgValue("--route-timeout-ms", inDeployGate ? "120000" : "30000"), 10);

if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
  console.error("`--timeout-ms` must be a positive integer.");
  process.exit(2);
}

if (!Number.isFinite(routeTimeoutMs) || routeTimeoutMs <= 0) {
  console.error("`--route-timeout-ms` must be a positive integer.");
  process.exit(1);
}

if (!Number.isFinite(concurrency) || concurrency <= 0) {
  console.error("`--concurrency` must be a positive integer.");
  process.exit(2);
}

/** Readiness, not health: a degraded server (503) still renders every route's markup. */
const probe = async (url) => {
  const readyUrl = new URL("/api/health", url).toString();

  try {
    const response = await fetch(readyUrl, {
      method: "GET",
      signal: AbortSignal.timeout(2500),
    });
    return { ok: true, status: response.status, healthUrl: readyUrl };
  } catch (error) {
    return {
      ok: false,
      status: null,
      healthUrl: readyUrl,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};

/**
 * The production smoke's page markers, asked of the tree being checked. A marker the
 * page no longer says fails here, on the commit that renamed it; only the smoke read
 * them before, after the deploy (scripts/smoke-page-checks.mjs). A page that did not
 * render is reported and not judged, as a route the landmark audit cannot render is.
 */
const checkSmokeMarkers = async (readyBaseUrl) => {
  const missing = [];
  const unchecked = [];
  for (const check of SMOKE_PAGE_CHECKS) {
    try {
      const response = await fetch(new URL(check.path, readyBaseUrl), { signal: AbortSignal.timeout(routeTimeoutMs) });
      const html = await response.text();
      if (response.status !== 200) unchecked.push({ path: check.path, reason: `HTTP ${response.status}` });
      else {
        const markers = missingSmokeMarkers(html, check);
        if (markers.length > 0) missing.push({ path: check.path, markers });
      }
    } catch (error) {
      unchecked.push({ path: check.path, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return { missing, unchecked };
};

const reportResults = ({ results, smoke }) => {
  if (smoke.unchecked.length > 0) {
    const one = smoke.unchecked.length === 1;
    console.warn(`\n⚠ ${one ? "1 smoke page" : `${smoke.unchecked.length} smoke pages`} did not render, so ${one ? "its" : "their"} expected text was not checked:`);
    for (const page of smoke.unchecked) console.warn(`    ${page.path}  (${page.reason})`);
  }
  for (const page of smoke.missing) {
    console.error(`\n✗ ${page.path} no longer contains the text the production smoke test checks for:`);
    for (const marker of page.markers) console.error(`    "${marker}"`);
    console.error("    Update scripts/smoke-page-checks.mjs with the page's new wording.");
  }

  // A route that never rendered is reported, never counted as a violation.
  const unauditable = results.filter((result) => result.unauditable);
  const timedOut = results.filter((result) => result.timedOut);
  const violations = results.filter((result) => !result.ok && !result.unauditable && !result.timedOut);
  const audited = results.length - unauditable.length - timedOut.length;
  // Anchors are judged across every rendered route: which sections a page shows depends on
  // its data, but "no page renders this id" is a claim about the code.
  const auditedResults = results.filter((result) => !result.unauditable && !result.timedOut);
  const unresolvedAnchors = collectUnresolvedAnchors(auditedResults);

  for (const violation of violations) {
    console.error(`\n✗ ${violation.route}  (${violation.finalUrl})`);
    for (const issue of violation.issues) {
      console.error(`    ${issue}`);
    }
  }

  for (const entry of unresolvedAnchors) {
    console.error(`\n✗ ${entry.route}`);
    for (const anchor of entry.missing) {
      console.error(`    Links to #${anchor}, but no checked page has an element with that id.`);
    }
  }

  if (unauditable.length > 0) {
    const single = unauditable.length === 1;
    console.warn(`\n⚠ ${pages(unauditable.length)} could not be checked because ${single ? "it" : "they"} did not render:`);
    for (const route of unauditable) {
      const reason = route.status && route.status >= 400
        ? `HTTP ${route.status}`
        : route.issues.find((issue) => /error page|Fetch failed/.test(issue)) ?? "no page content";
      console.warn(`    ${route.route}  (${reason})`);
    }
    console.warn(`  Whether ${single ? "this page has" : "these pages have"} a working skip link is unknown.`);
  }

  // Fatal on its own: a container that reaches no route must not report "0 violations".
  if (timedOut.length > 0) {
    console.error(`\n✗ ${pages(timedOut.length)} did not respond in time:`);
    for (const route of timedOut) {
      console.error(`    ${route.route}  (${route.issues[0]})`);
    }
    console.error(
      "\nThe audit could not check these pages, so it cannot pass.",
    );
    return 1;
  }

  if (violations.length > 0 || unresolvedAnchors.length > 0) {
    console.error(
      `\nOf ${pages(audited)} that rendered, ${violations.length} had landmark problems and ${unresolvedAnchors.length} linked to a missing #id.`,
    );
    console.error(
      'Each page needs exactly one <main id="main-content">, exactly one skip link pointing at it, and every #link must point at an id that exists on some page.',
    );
    return 1;
  }

  const subject = audited === 1 ? "The 1 page that rendered has" : `All ${audited} pages that rendered have`;
  console.log(`\n✅ ${subject} one <main id="main-content"> and a skip link, and every #link points at an id that exists.`);
  if (smoke.missing.length > 0) return 1;
  const checked = SMOKE_PAGE_CHECKS.length - smoke.unchecked.length;
  console.log(`✅ ${checked === 1 ? "The 1 smoke page still says" : `All ${checked} smoke pages still say`} what the production smoke test checks for.`);
  return 0;
};

const run = async () => {
  const routes = await collectMainContentRouteSamples();
  console.log(`Checking ${pages(routes.length)} for one <main> landmark and a skip link.`);

  const audit = async (readyBaseUrl) => ({
    results: await auditMainContentRoutes({ baseUrl: readyBaseUrl, routes, concurrency, timeoutMs: routeTimeoutMs }),
    smoke: await checkSmokeMarkers(readyBaseUrl),
  });

  if (hasFlag("--no-dev")) {
    const initialProbe = await probe(baseUrl);
    if (!initialProbe.ok) {
      const detail = initialProbe.error ?? `status ${initialProbe.status}`;
      throw new Error(
        `--no-dev was passed but ${baseUrl} is not reachable (${initialProbe.healthUrl}: ${detail}).`,
      );
    }
    return reportResults(await audit(baseUrl));
  }

  // The worker bundle only matters when a fresh `serve:worker` will be started. A dev server
  // this checkout's lock file names compiles from source, so reusing it needs no build — and
  // the old probe-first rule built one that a reused server then went unused. A base URL the
  // caller named explicitly is audited as it answers; a non-local target is never stood in for.
  const explicitBaseUrl = hasFlag("--base-url") || process.env.LANDMARKS_BASE_URL !== undefined;
  const isLocalTarget = isLocalHostname(new URL(baseUrl).hostname);
  const checkoutServerClaimed = isLocalTarget && readCheckoutDevServer() !== null;
  const explicitLocalAnswering =
    explicitBaseUrl && isLocalTarget && (await probe(baseUrl)).ok;
  if (isLocalTarget && !checkoutServerClaimed && !explicitLocalAnswering) {
    ensureWorkerBundle();
  }

  return withDevServer({
    baseUrl,
    outDir: "artifacts/landmarks",
    logName: "check-main-content-landmarks.dev.log",
    devScript: "serve:worker",
    timeoutMs,
    // A second, fresh start in the deploy gate only: a cold container's first start is the
    // one that has missed its deadline (dev-server.lib.mjs). Locally a failure is real.
    startAttempts: inDeployGate ? 2 : 1,
    explicitBaseUrl,
    probe,
    onStatus: (message) => console.log(message),
    body: audit,
  }).then(reportResults);
};

run().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
