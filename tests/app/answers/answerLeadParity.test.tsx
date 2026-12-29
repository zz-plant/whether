import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { answerPages } from "../../../app/answers/decisionPages";
import { decisionAnswerOutputSchema, runAgentTool } from "../../../lib/agent/tools";
import { buildAnswerLead } from "../../../lib/answers/thisWeeksAnswer";
import * as weeklyBriefSnapshot from "../../../lib/report/brief/weeklyBriefSnapshot";
import { buildReportDataFixture } from "../../fixtures/reportFixtures";
import { jsonLdIn, questionNodesIn, visibleTextOf } from "../../fixtures/questionMarkup";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const mockAny: any = mock;

/* `ReportCta` calls `useRouter`, which `renderToStaticMarkup` does not mount. Spread, so every
   other export stays the real one (tests/app/answers/answerPageReaderCopy.test.tsx says why). */
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/*
 * The bundled reading has every area open, so a held week is served from a fixture: Freezing,
 * funding pressure 90 and risk appetite 30 against the default lines. The page and `get_answer`
 * both read `loadWeeklyBriefSnapshot`; it is replaced by one that returns the fixture while a
 * test asks for it and the real loader otherwise, so the other suites in this process are
 * served exactly as before. Captured before the mock, which patches the module in place.
 */
const { loadWeeklyBriefSnapshot: loadBundled, buildWeeklyBriefSnapshot } = weeklyBriefSnapshot;
let reading: "bundled" | "held" = "bundled";

const heldReportData = buildReportDataFixture({
  assessment: {
    regime: "SCARCITY",
    regimeTransition: null,
    scores: { tightness: 90, riskAppetite: 30 },
    diagnostics: { confidence: "HIGH", transitionWatch: false },
  },
});

mockAny.module("../../../lib/report/brief/weeklyBriefSnapshot", () => ({
  ...weeklyBriefSnapshot,
  loadWeeklyBriefSnapshot: async (...args: Parameters<typeof loadBundled>) =>
    reading === "bundled"
      ? loadBundled(...args)
      : {
          reportResult: { ok: true, data: heldReportData },
          reportData: heldReportData,
          degraded: false,
          snapshot: buildWeeklyBriefSnapshot({ reportData: heldReportData, degraded: false }),
        },
}));

afterEach(() => {
  reading = "bundled";
});

const renderAnswer = async (slug: string) => {
  const { DecisionAnswerPageContent } = await import("../../../app/answers/decisionAnswerPageContent");
  return renderToStaticMarkup(await DecisionAnswerPageContent({ slug, route: `/answers/${slug}` }));
};

/** The FAQPage's answer to the page's own question: the text a rich result shows. (The copied
    brief reads the same `leadAnswer` as the card; it is a client prop, so static markup does not
    carry it.) */
const faqLead = (html: string, question: string) =>
  jsonLdIn(html).flatMap(questionNodesIn).find((node) => node.name === question)?.acceptedAnswer.text;

const answerFor = async (slug: string) => {
  const page = answerPages.find((candidate) => candidate.slug === slug);
  assert.ok(page, slug);
  const { reportData, snapshot } = await weeklyBriefSnapshot.loadWeeklyBriefSnapshot();
  const mappedRules = snapshot.homeBriefModel.decisionRules.filter((rule) => page.mappedDecisionAreas.includes(rule.area));
  const shared = buildAnswerLead({ page, mappedRules, scores: reportData.assessment.scores });
  const agent = decisionAnswerOutputSchema.parse(await runAgentTool("get_answer", { question: slug }, "http"));
  const html = await renderAnswer(slug);
  return { page, shared, agent, html };
};

/*
 * Feature log §1.1.109 led the answer pages with this week's standing ("No, not this week:
 * hiring is open until risk appetite falls below 44. It's 52 now.") and left `get_answer` on the
 * page's rule alone, so an assistant quoting Whether opened on a different line from the page a
 * reader would open. Both read `buildAnswerLead` through the answer object now; this holds the
 * page's card, its FAQ answer and the tool to the one sentence, in a week the area is open and
 * one it is on hold.
 */
describe("an answer page and get_answer open on the same sentence", () => {
  const cases = [
    { reading: "bundled", slug: "should-we-freeze-or-selectively-hire", opens: /^No, not this week: hiring is open until \w[\w ]* (falls below|rises above) \d+\. It's \d+ now\./ },
    { reading: "bundled", slug: "should-startups-hire-engineers-right-now", opens: /^Yes, this week: hiring is open until / },
    { reading: "held", slug: "should-we-freeze-or-selectively-hire", opens: /^Yes, this week: hiring is on hold until \w[\w ]* (falls below|rises above) \d+\. It's \d+ now\./ },
    { reading: "held", slug: "should-startups-hire-engineers-right-now", opens: /^Not this week: hiring is on hold until / },
  ] as const;

  for (const testCase of cases) {
    it(`${testCase.slug}, hiring ${testCase.reading === "held" ? "on hold" : "open"}`, async () => {
      reading = testCase.reading;
      const { page, shared, agent, html } = await answerFor(testCase.slug);

      assert.match(shared.leadAnswer, testCase.opens);
      assert.ok(shared.thisWeek && shared.leadAnswer.startsWith(shared.thisWeek), "the week's sentence comes first");
      assert.ok(shared.leadAnswer.endsWith(page.shortAnswer), "and the page's rule follows it");

      assert.equal(agent.leadAnswer, shared.leadAnswer, "get_answer returns the shared lead");
      assert.equal(agent.shortAnswer, page.shortAnswer, "and keeps the rule on its own");
      assert.ok(agent.attributionSnippet.endsWith(`"${shared.leadAnswer}"`), "its quotable line quotes the lead");

      /* The card prints the same answer in its parts (2026-12-22): the verdict as the largest line,
         the line it waits on beside today's score, then the page's rule. */
      const text = visibleTextOf(html);
      assert.ok(shared.verdict && shared.leadAnswer.startsWith(shared.verdict.replace(/\.$/, "")), "the verdict opens the lead");
      assert.ok(text.includes(shared.verdict), "the card under the question prints the verdict");
      const [, line, score] = /(falls below \d+|rises above \d+)\. It's (\d+) now\./.exec(shared.leadAnswer) ?? [];
      assert.ok(line && score, "the lead names a line and today's score");
      assert.ok(text.includes(`${line.replace(/^(falls|rises) /, "")} (now ${score})`), "and the card names the same line from the same score");
      assert.ok(text.includes(page.shortAnswer), "then the page's rule");
      assert.ok(faqLead(html, page.title)?.startsWith(shared.leadAnswer), "the FAQPage answer opens on it");
    });
  }

  it("serves the fixture's week only while a test asks for it", async () => {
    const bundled = await weeklyBriefSnapshot.loadWeeklyBriefSnapshot();
    assert.notEqual(bundled.reportData, heldReportData);
  });
});

/*
 * "Should startups raise capital now?" opened on "Not this week: fundraising is on hold." until
 * 2026-12-29, which read as "wait" to a founder whose cash had already set the date. The three
 * pages about when to raise open on the runway to start at, in any week, and the week follows.
 */
describe("the pages about when to raise open on the reader's cash", () => {
  const pages = [
    { slug: "should-startups-raise-capital-now", verdict: "Raise now if you're down to 12 months of runway." },
    { slug: "should-we-raise-a-series-a-now", verdict: "Yes, if you have growth you can repeat." },
    { slug: "how-much-runway-should-we-have-before-we-raise", verdict: "About 12 months when you start raising." },
  ] as const;

  for (const week of ["bundled", "held"] as const) {
    for (const { slug, verdict } of pages) {
      it(`${slug}, fundraising ${week === "held" ? "on hold" : "open"}`, async () => {
        reading = week;
        const { page, shared, agent, html } = await answerFor(slug);
        const text = visibleTextOf(html);

        assert.equal(shared.verdict, verdict);
        assert.ok(shared.leadAnswer.startsWith(verdict), "the lead opens on the cash");
        assert.equal(agent.leadAnswer, shared.leadAnswer, "and get_answer opens on the same words");
        assert.ok(faqLead(html, page.title)?.startsWith(shared.leadAnswer), "as the FAQPage answer does");

        assert.ok(text.includes(verdict), "the card prints it");
        assert.match(text, /6 months to close the round and 6 months of cash left/, "with the months it is made of");
        assert.match(html, /href="\/operate\/financial"/, "and the way to change them");
        assert.doesNotMatch(text, /Not this week|This week: fundraising/);

        const cashAt = text.indexOf("6 months to close the round");
        const weekAt = text.indexOf(week === "held" ? "Restart when" : "Pause if");
        assert.ok(cashAt > 0 && weekAt > cashAt, "this week's conditions come after the cash");
        if (week === "held") {
          assert.match(shared.leadAnswer, /If it's still on hold when you're down to 12 months, start anyway\./);
          assert.ok(text.includes("If it's still on hold when you're down to 12 months, start anyway."));
        } else {
          assert.match(shared.leadAnswer, /you can start early\. Fundraising is open until /);
          assert.doesNotMatch(text, /start anyway/);
        }
      });
    }
  }

  it("says on every other page that finds fundraising on hold that cash sets the date", async () => {
    reading = "held";
    const { shared, html } = await answerFor("should-startups-raise-a-bridge-round-now");
    const note = /start raising when runway is down to about 12 months, even if fundraising is still on hold/;
    assert.match(shared.leadAnswer, /^This week: fundraising is on hold until /);
    assert.match(shared.leadAnswer, note);
    assert.match(visibleTextOf(html), note);
    reading = "bundled";
    assert.doesNotMatch((await answerFor("should-startups-raise-a-bridge-round-now")).shared.leadAnswer, note);
  });
});
