import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { isLandingEvent, landingPageGroup, resolveLandingStep, summarizeLandings } from "../../lib/landingTelemetry";

/*
 * The bounce measure: a landing from outside, then whether the tab opened a second page.
 * It carries a page template and an arrival bucket, never a path or a referrer.
 */
const HOST = "whether.work";

describe("landing page groups", () => {
  it("names a template, never the page", () => {
    assert.equal(landingPageGroup("/"), "/");
    assert.equal(landingPageGroup("/answers"), "/answers");
    assert.equal(landingPageGroup("/answers/should-startups-raise-capital-now"), "/answers/*");
    assert.equal(landingPageGroup("/companies/stripe/engineering"), "/companies/*");
  });

  it("folds a path the site does not have into one value", () => {
    assert.equal(landingPageGroup("/wp-admin/setup.php"), "other");
    assert.equal(landingPageGroup("/not-a-section"), "other");
  });
});

describe("what a page view sends", () => {
  it("counts a first page reached from a search engine as a landing", () => {
    const step = resolveLandingStep({ stored: null, pathname: "/answers/x", referrer: "https://www.google.com/", currentHost: HOST });
    assert.deepEqual(step.event, { type: "landed", page: "/answers/*", source: "search" });
    assert.deepEqual(step.next, { path: "/answers/x", page: "/answers/*", continued: false });
  });

  it("counts a typed or bookmarked visit as direct", () => {
    const step = resolveLandingStep({ stored: null, pathname: "/", referrer: "", currentHost: HOST });
    assert.deepEqual(step.event, { type: "landed", page: "/", source: "direct" });
  });

  it("does not count a link from this site opened in a new tab", () => {
    const step = resolveLandingStep({ stored: null, pathname: "/history", referrer: "https://whether.work/", currentHost: HOST });
    assert.equal(step.event, null);
    assert.equal(step.next?.continued, true, "and its later moves are not counted as going on");
  });

  it("sends one continue, for the landing's template, on the first different page", () => {
    const landed = { path: "/answers/x", page: "/answers/*", continued: false };
    const step = resolveLandingStep({ stored: landed, pathname: "/operate", referrer: "https://www.google.com/", currentHost: HOST });
    assert.deepEqual(step.event, { type: "continued", page: "/answers/*" });
    const third = resolveLandingStep({ stored: step.next, pathname: "/history", referrer: "", currentHost: HOST });
    assert.equal(third.event, null);
  });

  it("sends nothing on a reload of the landing page", () => {
    const landed = { path: "/", page: "/", continued: false };
    assert.equal(resolveLandingStep({ stored: landed, pathname: "/", referrer: "", currentHost: HOST }).event, null);
  });

  it("treats a stored value it did not write as a new tab", () => {
    const step = resolveLandingStep({ stored: { path: 3 }, pathname: "/", referrer: "", currentHost: HOST });
    assert.equal(step.event?.type, "landed");
  });
});

describe("the intake", () => {
  it("accepts the two events", () => {
    assert.ok(isLandingEvent({ type: "landed", page: "/answers/*", source: "search" }));
    assert.ok(isLandingEvent({ type: "continued", page: "/" }));
  });

  it("refuses a path, a referrer, an extra key or an internal landing", () => {
    assert.ok(!isLandingEvent({ type: "landed", page: "/answers/should-startups-raise-capital-now", source: "search" }));
    assert.ok(!isLandingEvent({ type: "landed", page: "/", source: "search", referrer: "https://google.com" }));
    assert.ok(!isLandingEvent({ type: "continued", page: "/", source: "search" }));
    assert.ok(!isLandingEvent({ type: "landed", page: "/", source: "internal" }));
    assert.ok(!isLandingEvent({ type: "left", page: "/" }));
    assert.ok(!isLandingEvent(["landed"]));
  });
});

describe("the bounce report", () => {
  it("is one minus the share of landings that went on, by template", () => {
    const rows = summarizeLandings([
      { type: "landed", page: "/answers/*", source: "search" },
      { type: "landed", page: "/answers/*", source: "ai" },
      { type: "landed", page: "/answers/*", source: "search" },
      { type: "landed", page: "/answers/*", source: "direct" },
      { type: "continued", page: "/answers/*" },
      { type: "landed", page: "/", source: "direct" },
      { type: "continued", page: "/" },
      { type: "continued", page: "/" },
    ]);
    assert.deepEqual(rows, [
      { page: "/answers/*", landed: 4, continued: 1, bounce: 0.75 },
      { page: "/", landed: 1, continued: 2, bounce: 0 },
    ]);
  });
});
