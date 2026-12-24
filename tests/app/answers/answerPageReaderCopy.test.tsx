import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { answerPages } from "../../../app/answers/decisionPages";
import { indexableSignalsClusters } from "../../../app/signals/clusterRoutes";
import { compositeSignalScales } from "../../../lib/report/wording/signalTranslations";
import { decisionAnswerOutputSchema, runAgentTool } from "../../../lib/agent/tools";
import { buildAnswerObject } from "../../../lib/answers/answerObject";
import { loadWeeklyBriefSnapshot } from "../../../lib/report/brief/weeklyBriefSnapshot";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const mockAny: any = mock;

/*
 * `ReportCta` calls `useRouter`, and `renderToStaticMarkup` mounts no app router.
 * That one hook is the whole of what this file needs replaced — so the real
 * module is spread and only the hook is overridden.
 *
 * Replacing the module wholesale is what the first version did, and `mock.module`
 * patches the registry process-wide: three suites that reach `permanentRedirect`
 * through a route then failed to link, in whichever shuffled orders put this file
 * first. A stub that is narrower than the module it stands in for is a decision
 * about every other file in the run.
 */
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/*
 * These eleven URLs are where a stranger meets this product. They printed the
 * two composite scores bare — "current tightness: 79 / 100" — under a name no
 * other surface uses, with no scale, no plain-English band and no glossary link,
 * while all three of those primitives sat on the pages a returning reader
 * already knows their way around. The FAQ answer, which is the text a rich
 * result shows, carried the same bare comparison.
 *
 * Rendered, per the rule in docs/agents/lessons/tests-and-copy-rules.md. The page reads through
 * `loadWeeklyBriefSnapshot`, which falls back to the bundled snapshot offline,
 * so the markup is available here without serving an upstream.
 */

const renderAnswer = async (slug: string) => {
  const { DecisionAnswerPageContent } = await import("../../../app/answers/decisionAnswerPageContent");
  return renderToStaticMarkup(await DecisionAnswerPageContent({ slug, route: `/answers/${slug}` }));
};

/** Names for the two scores that belong to the engine, not to the page. */
const ENGINE_VOCABULARY = /\b(tightness|noindex|riskAppetite)\b/i;

describe("answer page reader copy", () => {
  it("keeps each enduring answer visible beside dated market guidance", async () => {
    for (const slug of ["when-should-startups-cut-burn", "should-startups-hire-engineers-right-now", "should-startups-raise-capital-now"]) {
      const page = answerPages.find((entry) => entry.slug === slug)!;
      const html = await renderAnswer(slug);
      const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
      assert.ok(visible.includes(page.shortAnswer), `${slug} lost its question-specific answer`);
      assert.ok(visible.includes("What to check at your company"));
      assert.ok(visible.includes("Decision note to fill in"));
      assert.ok(visible.includes("Data as of"), "the card's trust strip dates the market guidance, once");
      assert.ok(!visible.includes("Market guidance as of"), "and no second line dates it again");
      assert.ok(visible.includes('href="/"'));
      const faqScript = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1];
      assert.ok(faqScript?.includes(page.shortAnswer), "structured answer must retain the same enduring answer");
    }
  });

  it("gives every bare score a name, a scale, and a reading", async () => {
    const html = await renderAnswer(answerPages[0]?.slug ?? "");

    /* Each score is drawn on its ladder now, against the line that would change
       this answer — the same primitive the homepage and /trust use. The claim
       is unchanged: no score appears without a name, a scale and a reading. */
    assert.match(html, /Funding pressure<\/span><span[^>]*>\d+ of 100 · \d+ pts (above|below) \d+\b/);
    assert.match(html, /Risk appetite<\/span><span[^>]*>\d+ of 100 · \d+ pts (above|below) \d+\b/);
    assert.equal((html.match(/data-score-ladder/g) ?? []).length, 2, "both composite scores are drawn against their line");
    assert.ok(
      html.includes(compositeSignalScales.tightness.directionLabel),
      "no scale note under the funding pressure score",
    );
    assert.ok(
      html.includes(compositeSignalScales.riskAppetite.directionLabel),
      "no scale note under the risk appetite score",
    );
    // The scale note and the plain-English band above carry the meaning on the
    // page, so nothing here should send a first-time reader somewhere else to decode it.
    assert.ok(!html.includes('href="/glossary"'), "the page still sends a reader to the glossary");
  });

  it("keeps the engine's own vocabulary off every one of them", async () => {
    for (const page of answerPages) {
      const html = await renderAnswer(page.slug);
      /* A URL is not a word said to a reader, and `/signals/capital-tightness-watch` is a public one. */
      const found = ENGINE_VOCABULARY.exec(html.replace(/href="[^"]*"/g, ""));
      assert.equal(found, null, `/answers/${page.slug} said "${found?.[0]}" to a reader`);
    }
  });

  it("links the page that says what would change an answer to each signal, for that decision", async () => {
    const reached = new Set<string>();
    for (const page of answerPages) {
      const html = await renderAnswer(page.slug);
      const links = [...html.matchAll(/href="(\/signals\/[a-z-]+\/[a-z-]+)"/g)].flatMap((match) => match[1] ?? []);
      assert.equal(new Set(links).size, indexableSignalsClusters.length, page.slug);
      links.forEach((link) => reached.add(link));
    }
    assert.ok(reached.size >= indexableSignalsClusters.length * 3, `reached only ${reached.size} scenario pages`);
  });

  it("states both numbers in the rich result the way the page states them", async () => {
    const html = await renderAnswer(answerPages[0]?.slug ?? "");
    const faq = html.slice(html.indexOf("FAQPage"), html.indexOf("</script>"));

    assert.match(faq, /Risk appetite is \d+ of 100/);
    assert.match(faq, /Funding pressure is \d+ of 100/);
  });

  it("dates a reviewed answer from the content ledger", async () => {
    const slug = "should-startups-raise-prices-now";
    const html = await renderAnswer(slug);
    const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    assert.match(visible, /Answer last reviewed: 2026-11-02\./);
  });

  /*
   * The page and `get_answer` each rebuilt the answer from the same fields, so a
   * change to one could leave the other on the old text. Both read
   * `buildAnswerObject` now; this pins that the page's visible answer and the
   * agent's payload are the same object.
   */
  it("serves the agent the same answer the page renders", async () => {
    const slug = "should-startups-raise-prices-now";
    const page = answerPages.find((candidate) => candidate.slug === slug);
    assert.ok(page);

    const { reportData, snapshot } = await loadWeeklyBriefSnapshot();
    const mappedRules = snapshot.homeBriefModel.decisionRules.filter((rule) => page.mappedDecisionAreas.includes(rule.area));
    const object = buildAnswerObject({
      page,
      recordDateLabel: reportData.recordDateLabel,
      regime: reportData.assessment.regime,
      scores: reportData.assessment.scores,
      mappedRules,
    });

    const agent = decisionAnswerOutputSchema.parse(
      await runAgentTool("get_answer", { question: slug }, "http"),
    );

    assert.equal(agent.shortAnswer, object.shortAnswer);
    assert.equal(agent.leadAnswer, object.leadAnswer, "tests/app/answers/answerLeadParity.test.tsx holds it to the page");
    assert.equal(agent.directAnswer, object.directAnswer);
    assert.deepEqual(agent.companyInputs, object.companyInputs);
    assert.equal(agent.decisionNoteTemplate, object.decisionNote);
    assert.deepEqual(agent.rulesInForce, object.rules.map((rule) => ({
      area: rule.area,
      actionNow: rule.actionNow,
      pauseIf: rule.pauseIf,
      resumeWhen: rule.resumeWhen,
    })));

    const visible = (await renderAnswer(slug))
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
    assert.ok(visible.includes(object.shortAnswer), "the page renders the object's short answer");
    assert.ok(visible.includes(object.directAnswer), "the page renders the object's direct answer");
    assert.ok(visible.includes(object.decisionNote), "the page renders the object's decision note");
    for (const input of object.companyInputs) {
      assert.ok(visible.includes(input), `the page renders the object's company input: ${input}`);
    }
  });

  /* The four pages added for search questions on 2026-12-15 each print one reading of their
     own; the page and `get_answer` print the same block, in the first HTML. */
  it("prints each page's own reading, and serves the agent the same lines", async () => {
    for (const page of answerPages.filter((candidate) => candidate.liveSection)) {
      const html = await renderAnswer(page.slug);
      assert.ok(html.includes(`data-answer-reading="${page.liveSection}"`), `${page.slug} lost its reading`);
      const agent = decisionAnswerOutputSchema.parse(await runAgentTool("get_answer", { question: page.slug }, "http"));
      assert.ok(agent.reading, `${page.slug}: get_answer lost the reading`);
      assert.ok(agent.reading.lines.length >= 2, `${page.slug}: the reading has lines`);
      const visible = html.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
      assert.ok(visible.includes(agent.reading.heading), `${page.slug}: page and agent share the heading`);
      for (const line of agent.reading.lines) assert.ok(visible.includes(line), `${page.slug}: page lost reading line ${line}`);
    }
    const plain = decisionAnswerOutputSchema.parse(await runAgentTool("get_answer", { question: "should-startups-raise-prices-now" }, "http"));
    assert.equal(plain.reading, undefined, "a page with no reading gets none");
  });

  it("renders each page's own watchouts and questions, not a template body", async () => {
    for (const page of answerPages) {
      if (!page.watchouts?.length && !page.faq?.length) continue;
      const html = await renderAnswer(page.slug);
      const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
      if (page.watchouts?.length) {
        assert.ok(visible.includes("Common ways this goes wrong"), `${page.slug} lost its watchouts heading`);
        for (const watchout of page.watchouts) {
          assert.ok(visible.includes(watchout), `${page.slug} lost watchout: ${watchout}`);
        }
      }
      if (page.faq?.length) {
        assert.ok(visible.includes("Common questions"), `${page.slug} lost its questions heading`);
        const faqScript = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? "";
        for (const item of page.faq) {
          assert.ok(visible.includes(item.question), `${page.slug} lost question: ${item.question}`);
          assert.ok(visible.includes(item.answer), `${page.slug} lost answer: ${item.question}`);
          assert.ok(faqScript.includes(item.question), `${page.slug} question missing from FAQPage`);
        }
      }
    }
  });
});
