import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const mockAny: any = mock;

/* The month picker reaches the router through next/navigation, which
   renderToStaticMarkup never mounts. Spread rather than replaced: `mock.module`
   patches the registry process-wide (see recordRoutesReadingOrder). */
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { buildSignalsPageModel, focusLabelByTab } = await import("../../../app/signals/evidencePageModel");
const { signalsEvidenceSections } = await import("../../../app/signals/components/evidencePageBody");

/*
 * /signals and /trust explained the same two scores from two ends until 2026-12-23, and /signals
 * ended in seven closed questions. One page now: what changed, how the scores are worked out,
 * whether the data is current, what would make the guidance wrong, and two instruments to try.
 */
const model = await buildSignalsPageModel();
/* The line settings name the inputs too where the reading offers a choice of them. */
const LINES_QUESTION = model.inputChoice
  ? "What would conditions be with different lines or inputs?"
  : "What would conditions be with different lines?";
const PAST_QUESTION = "What was the guidance in an earlier month?";
const render = (searchParams?: Record<string, string>) =>
  renderToStaticMarkup(<>{signalsEvidenceSections({ model, focusLabelByTab, searchParams })}</>);
const html = render();
const instruments = html.slice(html.indexOf('id="instruments"'));

/** The answer printed right after a question, inside the same summary or trigger. */
const summaryAnswer = (markup: string, question: string) => {
  const start = markup.indexOf(question);
  assert.ok(start >= 0, question);
  const tail = markup.slice(start + question.length);
  const match = tail.match(/^\s*<span class="font-normal text-slate-400" data-instrument-answer="true">([^<]+)</);
  return match?.[1];
};

describe("/signals leads with the delta and folds its instruments", () => {
  it("opens on what changed, then answers in the order a reader asks", () => {
    const order = ["what-changed", "formula-reference", "source-board", "revisit-call", "instruments"].map((id) => html.indexOf(`id="${id}"`));
    assert.ok(order.every((at) => at !== -1), String(order));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.ok(!html.includes('id="call-lines"'));
    assert.ok(html.includes('href="/#weather-map"'));
    assert.doesNotMatch(html, /What this means now|id="decision-summary"/);
  });

  /* A link opens the panels the sender had open (ui-ux-standards §XII). `rate` and
     `split-record` are the keys links to /trust carried; they arrive here by its redirect. */
  it("opens the fold a link names by its query key, and only that one", () => {
    const openSummaries = (searchParams: Record<string, string>) =>
      [...render(searchParams).matchAll(/<details[^>]*\sopen(?:=""|\s|>)[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>/g)].map((match) =>
        (match[1] ?? "").replace(/<[^>]+>/g, "").trim(),
      );
    for (const [key, value, starts] of [
      ["composition", "1", "This week’s scores"],
      ["rate", "3.85", "This week’s scores"],
      ["derivation", "1", "The method"],
      ["split-record", "1", "The method"],
    ] as const) {
      const open = openSummaries({ [key]: value });
      assert.equal(open.length, 1, `${key}: ${open.join(" | ")}`);
      assert.ok(open[0]?.startsWith(starts), `${key} opens ${open[0]}`);
    }
    assert.deepEqual(openSummaries({}), [], "none opens by default");
  });

  it("keeps two instruments, each titled with its question", () => {
    assert.ok(instruments.includes(LINES_QUESTION));
    assert.ok(instruments.includes(PAST_QUESTION));
    assert.equal((instruments.match(/data-instrument-answer/g) ?? []).length, 2);
    for (const link of ["/signals/yield-curve-flip-watch", "/history"]) assert.ok(instruments.includes(`href="${link}"`), link);
  });

  /* Whether today's feeds are current says nothing about a past month. */
  it("leaves today's sources off a past month, and off its index", async () => {
    const past = await buildSignalsPageModel({ month: "10", year: "2022" });
    const markup = renderToStaticMarkup(<>{signalsEvidenceSections({ model: past, focusLabelByTab, searchParams: { month: "10", year: "2022" } })}</>);
    for (const id of ["source-board", "revisit-call"]) {
      assert.ok(!markup.includes(`id="${id}"`), id);
      assert.ok(!past.sectionLinks.some((link) => link.href === `#${id}`), id);
    }
    assert.ok(markup.includes('id="formula-reference"'));
  });
});

/* Each closed question carries its answer, checked against what its own panel draws
   (ui-ux-standards §XV). */
describe("/signals answers each closed question in its summary", () => {
  /* With the published inputs, the answer is what it was before the inputs joined the panel. */
  it("lines: the lines in force, in the words of the panel's defaults line", () => {
    const { thresholds } = model.assessment;
    assert.equal(
      summaryAnswer(html, LINES_QUESTION),
      `Lines now: rate ${thresholds.baseRateTightness}% · funding pressure ${thresholds.tightnessRegime} · risk appetite ${thresholds.riskAppetiteRegime}`,
    );
  });

  /* A link that leaves an input out opens on the panel, and the row answers with what it
     gives, conditions first, from the engine's run for that choice. */
  it("lines: with an input left out, the row opens and answers with what that gives", async () => {
    assert.ok(model.inputChoice, "the bundled reading offers a choice of inputs");
    const without = await buildSignalsPageModel({ without: "curve" });
    assert.equal(without.inputChoice?.changed, true);
    const markup = renderToStaticMarkup(
      <>{signalsEvidenceSections({ model: without, focusLabelByTab, searchParams: { without: "curve" } })}</>,
    );
    const answer = summaryAnswer(markup, "What would conditions be with different lines or inputs?");
    assert.equal(answer, without.inputChoice?.result);
    assert.match(answer ?? "", /^(Freezing|Cloudy|Stormy|Sunny) (either way|instead of (Freezing|Cloudy|Stormy|Sunny)): without the gap between long and short rates, risk appetite would (still )?be \d+\.$/);
    assert.match(markup, /id="input-choice-result"/, "the panel is open, its boxes rendered");
  });

  /* The summary is the one place the count prints: the timeline under it carried a
     "Changes in conditions" card with the same sentence until 2026-10-14. */
  it("past months: the change count, printed once", () => {
    const answer = summaryAnswer(html, "What was the guidance in an earlier month?");
    assert.ok(answer && /^Conditions (held through all|changed (once|\d+ times) in) (of )?the last \d+ months$/.test(answer), answer);
    const timeline = html.slice(html.indexOf('id="regime-timeline"'));
    assert.ok(!timeline.includes(answer), "the timeline under it does not repeat it");
  });

  /* The picture beside the question is hidden from assistive tech, the sentence carrying the
     meaning, and draws one cell per month the sentence counts. */
  it("past months: the preview draws the months the answer counts, and holds no link", () => {
    const summary = [...instruments.matchAll(/<summary[^>]*>([\s\S]*?)<\/summary>/g)].map((match) => match[1] ?? "").find((entry) => entry.includes(PAST_QUESTION)) ?? "";
    assert.match(summary, /<span aria-hidden="true"[^>]*data-instrument-preview/);
    assert.doesNotMatch(summary, /<a\b/);
    const cells = [...summary.matchAll(/data-regime="(\w+)" class="record-week-cell/g)].map((match) => match[1]);
    assert.deepEqual(cells, model.regimeSeries.map((entry) => entry.regime));
  });
});

describe("/signals what-changed table and rails", () => {
  it("gives the short-term rate a reason like every other row, not a bare dash", () => {
    const row = html.slice(html.indexOf('data-signal="baseRate"'), html.indexOf("</tr>", html.indexOf('data-signal="baseRate"')));
    assert.match(row, /Rates are the biggest single input to funding pressure/);
    assert.doesNotMatch(row, /<td[^>]*><span class="text-slate-500">—<\/span><\/td>\s*$/);
  });

});
