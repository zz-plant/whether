import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { SubscribeForm } from "../app/components/SubscribeForm";
import { areaEmailLabel } from "../app/components/emailCallLabels";
import { requestSubscription } from "../app/components/subscribeRequest";
import type { PlanLines } from "../lib/alert/planLines";
import { decisionAreaOrder } from "../lib/report/boundedDecisionRules";
import { serveUnreachableUpstreams } from "./fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const mockAny: any = mock;

/* `ReportCta` calls `useRouter`, and static markup mounts no router: only that hook is replaced. */
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/*
 * One clear ask on each page (2026-12-23, log §1.1.126). What an email button promises has to
 * be what the request behind it signs the reader up for.
 */
const HIRING: PlanLines = {
  area: "hiring",
  pause: [{ metric: "tightness", operator: ">", value: 76 }],
  resume: [{ metric: "tightness", operator: "<", value: 66 }],
};

describe("the email under an answer", () => {
  it("names the change its reader is waiting for, in every area", () => {
    assert.equal(areaEmailLabel("hiring", true), "Email me when hiring restarts");
    assert.equal(areaEmailLabel("hiring", false), "Email me if hiring pauses");
    const labels = decisionAreaOrder.flatMap((area) => [areaEmailLabel(area, true), areaEmailLabel(area, false)]);
    assert.equal(new Set(labels).size, 10);
  });

  it("asks about the one area, says what else arrives, and does not promise a weekly email", () => {
    const html = renderToStaticMarkup(<SubscribeForm inline watch={{ line: HIRING, onHold: true }} moreHref="/share#subscribe-email" />);
    assert.match(html, />Email me when hiring restarts</);
    assert.match(html, /We’ll also email you when another area pauses or restarts, or conditions change\./);
    assert.doesNotMatch(html, /every Monday</);
  });

  it("sends the area's lines to join the ones already watched", async () => {
    const original = globalThis.fetch;
    let sent: unknown;
    Object.assign(globalThis, {
      fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
        assert.ok(typeof init?.body === "string");
        sent = JSON.parse(init.body);
        return new Response(JSON.stringify({ ok: true }));
      },
    });
    try {
      await requestSubscription("ops@example.com", { alerts: true, planLines: [HIRING], addPlanLines: true });
    } finally {
      globalThis.fetch = original;
    }
    assert.deepEqual(sent, { email: "ops@example.com", alerts: true, planLines: [HIRING], addPlanLines: true });
  });

  it("is the page's one filled button, above the copy button", async () => {
    const { DecisionAnswerPageContent } = await import("../app/answers/decisionAnswerPageContent");
    const slug = "should-startups-hire-engineers-right-now";
    const html = renderToStaticMarkup(await DecisionAnswerPageContent({ slug, route: `/answers/${slug}` }));
    assert.equal(html.match(/weather-button-primary/g)?.length, 1);
    assert.equal(html.match(/type="email"/g)?.length, 1);
    assert.ok(html.indexOf('type="email"') < html.indexOf("Copy decision brief"));
  });
});

describe("the other pages' next step", () => {
  it("links the offer /about makes to the form that keeps it", async () => {
    const { default: AboutPage } = await import("../app/about/page");
    const html = renderToStaticMarkup(<AboutPage />);
    assert.match(html, /<a href="\/operate#ops-plan-lines"[^>]*weather-button-primary[^>]*>Set your own lines</);
    assert.doesNotMatch(html, /<a[^>]*weather-button-primary[^>]*>Contact</, "the page's lead link is the form");
  });

  it("asks for the email on /history once its question is answered", () => {
    const page = readFileSync("app/history/page.tsx", "utf8");
    const ask = page.indexOf("<MondayCallCta");
    assert.ok(ask > page.indexOf("<TrackRecordSection"));
    assert.ok(ask < page.indexOf('id="published-briefs"'));
  });

  it("leads from the runway planner to the decision box, on its anchor", () => {
    assert.match(readFileSync("app/operate/[workstream]/page.tsx", "utf8"), /href="\/operate#ops-decision-shield"/);
    assert.match(readFileSync("app/operate/planningPageModel.ts", "utf8"), /id: "ops-decision-shield"/);
  });
});
