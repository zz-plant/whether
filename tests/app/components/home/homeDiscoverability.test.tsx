import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SubscribeForm } from "../../../../app/components/SubscribeForm";
import { ShareBriefButton } from "../../../../app/components/shareBriefButton";
import { PresentModeButton } from "../../../../app/components/PresentModeButton";
import { BoardSlidePreviewLink } from "../../../../app/components/home/BoardSlidePreviewLink";
import { FooterAgentColophon } from "../../../../app/components/footerAgentColophon";
import { isActivationEvent } from "../../../../lib/activationFunnel";
import { stressTestDecisionPlan } from "../../../../lib/decisionShield";
import { buildPlanTestHref } from "../../../../lib/navigation/planningNavigation";
import { decisionAreaOrder } from "../../../../lib/report/decisions/boundedDecisionRules";
import { AREA_TEST_PLANS, HOME_MONDAY_EMAIL_HASH, ROLE_FORMAT_LINKS } from "../../../../lib/report/home/homeSectionModel";
import { evaluateRegime } from "../../../../lib/regimeEngine";
import SharePage from "../../../../app/share/page";
import { ShareRail } from "../../../../app/components/shareRail";
import { buildAssistantLinks } from "../../../../lib/export/askAssistant";
import { siteUrl } from "../../../../lib/siteUrl";
import { attributesOf, countOf, documentOrder, textsOf } from "../../../fixtures/htmlQuery";
import { publishedArtifact, renderHome } from "../../../fixtures/renderHome";
import { renderOverlay } from "../../../fixtures/renderOverlay";
import { mountRouter, renderToHtml } from "../../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

describe("the Monday email", () => {
  it("is one field under the call on the homepage, on the anchor its links name", async () => {
    const page = await renderHome();
    assert.equal(countOf(page, `#${HOME_MONDAY_EMAIL_HASH} form input[type="email"]`), 1);
    assert.deepEqual(attributesOf(page, `#${HOME_MONDAY_EMAIL_HASH} a`, "href"), ["/share#subscribe-email"], "the other channels are one link away");
    const order = ["#weekly-call-title", `#${HOME_MONDAY_EMAIL_HASH}`, "#ask-decision"];
    assert.deepEqual(documentOrder(page, order), order, "it sits under the call, ahead of the sections");
    assert.equal(countOf(page, 'input[type="email"]'), 1, "one email field on the page, and no section asking again");
  });

  it("asks for an address and nothing else, and sends Monday's email", () => {
    const html = renderToStaticMarkup(<SubscribeForm inline />);
    assert.equal(html.match(/<input/g)?.length, 1, "no channel or frequency choice");
    assert.match(html, />Email me every Monday</);
    assert.doesNotMatch(html, /id="subscribe-email"/, "the full form's id stays the full form's");
  });

  it("says what else it sends, with alerts only and Slack, in one line under the field", () => {
    const html = renderToStaticMarkup(<SubscribeForm inline moreHref="/share#subscribe-email" />);
    assert.match(html, /Includes alerts when guidance changes and a monthly note\. Unsubscribe anytime\./);
    assert.match(html, /href="\/share#subscribe-email"[^>]*>\s*alerts only, Slack or Teams/);
  });

  it("leaves the plan as the page's one filled button", async () => {
    const form = renderToStaticMarkup(<SubscribeForm inline quiet />);
    assert.match(form, /<button type="submit" class="weather-button /);
    assert.doesNotMatch(form, /weather-button-primary/);
    assert.doesNotMatch(renderToStaticMarkup(<ShareBriefButton text="Hold new hires." showLabel />), /weather-button-primary/);
    const page = await renderHome();
    assert.deepEqual(attributesOf(page, "main .weather-button-primary", "href"), ["/operate"]);
    assert.equal(countOf(page, "[data-hero-next-step] .weather-button-primary"), 1, "in the card, on the first screen");
  });

  it("goes by one name on the full form too, and alerts only keeps its own", () => {
    const full = renderToStaticMarkup(<SubscribeForm />);
    assert.match(full, />Email me every Monday</);
    assert.doesNotMatch(full, />Subscribe</);
  });

  it("is counted apart from the full form", () => {
    assert.ok(isActivationEvent({ step: "committed", path: "/", commitment: "subscribed_inline" }));
  });
});

describe("the stress test's one-click examples", () => {
  const assessment = evaluateRegime({
    source: "https://example.com/treasury",
    record_date: "2026-08-31",
    fetched_at: "2026-08-31T09:00:00.000Z",
    isLive: true,
    yields: {
      oneMonth: 5.2,
      twoYear: 4.8,
      tenYear: 4.5,
    },
  });

  it("name a move the test grades, for every area but the one it has no rules for", () => {
    for (const area of decisionAreaOrder) {
      const plan = AREA_TEST_PLANS[area];
      if (area === "capital-raising") {
        assert.equal(plan, undefined, "the test says Not graded for a raise, so no link should open on that");
        continue;
      }
      assert.ok(plan, `${area} has no example`);
      const result = stressTestDecisionPlan(assessment, { planText: plan, lifecycle: "GROWTH" });
      assert.notEqual(result.verdict, null, `"${plan}" would open on "Not graded"`);
    }
  });

  it("carry the plan in the link the test reads it from", () => {
    assert.equal(buildPlanTestHref("Raise a $2M seed round"), "/operate?plan=Raise%20a%20%242M%20seed%20round#ops-decision-shield");
  });
});

describe("the formats a role came for", () => {
  it("point at versions /share has", async () => {
    const share = await renderToHtml(await SharePage());
    for (const { href } of ROLE_FORMAT_LINKS) {
      const hash = href.split("#")[1] ?? "";
      assert.equal(countOf(share, `#${hash}`), 1, `${href} opens nothing on /share`);
    }
  });
});

/*
 * The craft behind the folds (2026-11-21). Each of these existed and was
 * reachable only by knowing where to click: a 16px resize glyph opened a
 * three-slide deck, the board-slide export was a link halfway down /share, and
 * the Markdown/MCP doors were on /api-docs and /share alone. The doors are
 * labelled now, and the previews still cost nothing until a reader shows
 * interest.
 */
describe("the buried craft has a visible door", () => {
  it("labels the presentation deck and its key instead of an unlabeled glyph", () => {
    const html = renderToStaticMarkup(<PresentModeButton />);
    assert.match(html, />Present</);
    assert.match(html, /3-slide deck/);
    assert.match(html, />F</);
  });

  it("labels the board slide and loads no preview bytes until interest", () => {
    const html = renderToStaticMarkup(
      <BoardSlidePreviewLink href="/share#board-slide" label="Board slide" stage="Series B" />,
    );
    assert.match(html, />Board slide</);
    assert.match(html, /popover="hint"/);
    assert.doesNotMatch(html, /<img/, "the hovercard image mounts only after hover or focus");
  });

  it("puts the Markdown request and the MCP docs in the footer", () => {
    const html = renderToStaticMarkup(<FooterAgentColophon />);
    assert.match(html, /curl -H &quot;Accept: text\/markdown&quot; https:\/\/whether\.work/);
    assert.match(html, /href="\/api-docs"/);
    assert.match(html, /<output aria-live="polite"[^>]*data-visible="false"><\/output>/, "status bubble stays empty at rest so screen readers do not read a stale Copied");
  });

  it("carries the assistant handoff in the share rail", async () => {
    const artifact = publishedArtifact(await renderHome());
    const rail = renderOverlay(<ShareRail onClose={() => {}} />, { artifact });
    const links = buildAssistantLinks(`${siteUrl}${artifact.permalinkPath ?? "/"}`, artifact.recordDateLabel);
    assert.ok(links.length > 1);
    assert.match(textsOf(rail, "dialog")[0] ?? "", /Ask an assistant/);
    const hrefs = attributesOf(rail, "a", "href");
    for (const link of links) {
      assert.ok(hrefs.includes(link.href), `${link.name} opens with this week's brief`);
      assert.ok(textsOf(rail, "a").includes(link.name), "the names come from the one prompt builder, not a second list");
    }
    assert.doesNotMatch(renderOverlay(<ShareRail onClose={() => {}} />), /Ask an assistant/, "and only where there is a brief to hand over");
  });
});

describe("the oriented event", () => {
  it("carries a section name and nothing a reader typed", () => {
    assert.ok(isActivationEvent({ step: "oriented", path: "/", section: "what-it-changes" }));
    assert.ok(isActivationEvent({ step: "oriented", path: "/", section: "" }));
    assert.ok(isActivationEvent({ step: "oriented", path: "/" }), "events from before the field still parse");
    assert.equal(isActivationEvent({ step: "oriented", path: "/", section: "Raise $2M from Acme" }), false);
    assert.equal(isActivationEvent({ step: "oriented", path: "/", section: "x".repeat(65) }), false);
  });
});
