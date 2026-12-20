import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { serveUnreachableUpstreams } from "./fixtures/unreachableUpstreams";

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

const { buildSignalsPageModel, focusLabelByTab } = await import("../app/signals/evidencePageModel");
const { signalsEvidenceSections } = await import("../app/signals/components/evidencePageBody");

/*
 * /signals opened on "What this means now", the brief's call restated under
 * the shell's own stamp, and its charts disclosure opened by default: about
 * 2,000px of charts before the month picker, the reference cycle and the line
 * settings. It leads with the delta now, and every instrument is a closed
 * question.
 */
/* The page model carries the two month-end series the score strip draws, with the answer built
   from them: empty here, so the trends question is checked with a series below. */
const model = await buildSignalsPageModel(undefined, { tightnessTrend: [], riskAppetiteTrend: [] });
/* The line settings name the inputs too where the reading offers a choice of them. */
const LINES_QUESTION = model.inputChoice
  ? "What would conditions be with different lines or inputs?"
  : "What would conditions be with different lines?";
const html = renderToStaticMarkup(
  <>{signalsEvidenceSections({ model, focusLabelByTab })}</>,
);
const instruments = html.slice(html.indexOf('id="instruments"'));

const TREND = (values: number[]) => values.map((value, index) => ({ label: `M${index + 1}`, value }));
const trendsModel = await buildSignalsPageModel(undefined, { tightnessTrend: TREND([90, 70, 63]), riskAppetiteTrend: TREND([62, 60, 56]) });
const withTrends = renderToStaticMarkup(
  <>
    {signalsEvidenceSections({
      model: trendsModel,
      focusLabelByTab,
    })}
  </>,
);
/** The answer printed right after a question, inside the same summary or trigger. */
const summaryAnswer = (markup: string, question: string) => {
  const start = markup.indexOf(question);
  assert.ok(start >= 0, question);
  const tail = markup.slice(start + question.length);
  const match = tail.match(/^\s*<span class="font-normal text-slate-400" data-instrument-answer="true">([^<]+)</);
  return match?.[1];
};

describe("/signals leads with the delta and folds its instruments", () => {
  /* Two sections since 2026-10-27: the call-line ladders and "Pause if / Restart when"
     between them were the brief's "What would change our mind" drawn again, and
     the table links there instead. */
  it("opens on what changed, with no restated call and no second copy of the brief's lines", () => {
    assert.ok(html.indexOf('id="what-changed"') < html.indexOf('id="instruments"'));
    assert.ok(!html.includes('id="call-lines"'));
    assert.ok(html.includes('href="/#what-would-change"'));
    assert.doesNotMatch(html, /What this means now|id="decision-summary"/);
    assert.ok(!model.sectionLinks.some((link) => link.href === "#decision-summary"));
  });

  /* A link opens the panels the sender had open (ui-ux-standards §XII). Until 2026-10-27
     only the month picker (`advanced`) and the fossil record (`fossil`) carried a key, so
     a link to the rates chart, the curve, the score trends or the reference cycle arrived
     closed. The write direction is UrlDetails's own. */
  it("opens each instrument a link names by its query key, and only that one", () => {
    const openIds = (searchParams: Record<string, string>) => {
      const markup = renderToStaticMarkup(
        <>{signalsEvidenceSections({ model: trendsModel, focusLabelByTab, searchParams })}</>,
      );
      return [...markup.matchAll(/<details id="([^"]+)"[^>]*\sopen(?:=""|\s|>)/g)].map((match) => match[1]);
    };
    for (const [key, id] of [
      ["rates", "signal-diagnostics"],
      ["curve", "curve-context"],
      ["trends", "trends"],
      ["analog", "analog-pattern"],
      ["fossil", "fossil-record"],
    ] as const) {
      assert.deepEqual(openIds({ [key]: "1" }), [id], key);
    }
  });

  it("titles every instrument with its question, and opens none of them", () => {
    for (const question of [
      "What are interest rates doing?",
      "Has the recession warning gauge gone below zero in the past year?",
      "How have the two scores moved over the past year?",
      /* Was "What would the call be with different lines?": "the call" is
         retired reader vocabulary (lib/report/AGENTS.md). "or inputs" since the panel
         took which inputs count too (2026-11-18). */
      LINES_QUESTION,
      /* Was "What did the brief say…": a brief does not speak (tests/titleSubjects.test.ts). */
      "What was the guidance in an earlier month?",
      /* Not "When was it last like this?": the answer is the nearest of a few hand-picked
         cycles, not always the last time (2026-11-25). */
      "Which past cycle is this most like?",
      "Which zero-rate habits should we check for?",
    ]) {
      assert.ok(instruments.includes(question), question);
    }
    const details = instruments.match(/<details[^>]*>/g) ?? [];
    assert.ok(details.length >= 5, "the instruments are disclosures");
    assert.deepEqual(details.filter((tag) => /\sopen(=|\s|>)/.test(tag)), [], "none opens by default");
  });
});

/*
 * Six of the seven closed questions said only what was behind them; the
 * reference cycle alone printed its answer. Each now carries its answer, and
 * each answer is checked against what its own panel draws when opened, which
 * is the point: a summary that disagreed with the chart under it would cost
 * more than no summary (ui-ux-standards §XV).
 */
describe("/signals answers each closed question in its summary", () => {
  it("rates: the direction, then this week's 1-month rate, which the opened panel prints too", () => {
    const answer = summaryAnswer(withTrends, "What are interest rates doing?");
    const oneMonth = model.treasury.yields.oneMonth;
    assert.ok(typeof oneMonth === "number");
    assert.match(answer ?? "", new RegExp(`^(Rising|Falling|Holding): the 1-month rate is ${oneMonth.toFixed(2).replace(".", "\\.")}%`));
    const panel = withTrends.slice(withTrends.indexOf('id="signal-diagnostics"'), withTrends.indexOf('id="curve-context"'));
    assert.match(panel, new RegExp(`Latest: [^<]*1-month (<!-- -->)?${oneMonth.toFixed(2).replace(".", "\\.")}%`), "the panel prints the rate the summary quotes");
  });

  it("inversion: yes or no for the recession warning gauge, from the counts the chart's caption prints", () => {
    const answer = summaryAnswer(withTrends, "Has the recession warning gauge gone below zero in the past year?") ?? "";
    const caption = withTrends.match(/recession warning gauge(?:<!-- -->)? has been inverted\s*(?:<!-- -->)?\s*(\d+)\s*(?:<!-- -->)? of (?:<!-- -->)?(\d+)(?:<!-- -->)? months, the (?:<!-- -->)?2-year minus 3-month(?:<!-- -->)? spread (?:<!-- -->)?(\d+)/);
    assert.ok(caption, "the caption prints the counts");
    const [, longCount, months, shortCount] = caption;
    if (longCount === "0") {
      assert.ok(answer.startsWith(`No: the 10-year rate stayed above the 2-year rate`), answer);
      if (shortCount !== "0") assert.ok(answer.includes(`below the 3-month rate in ${shortCount} of them`), answer);
    } else {
      assert.ok(answer.startsWith(`Yes, in ${longCount} of the last ${months} months:`), answer);
    }
  });

  it("score trends: the move each cell prints, from the same window", () => {
    assert.equal(
      summaryAnswer(withTrends, "How have the two scores moved over the past year?"),
      "Funding pressure down 27 to 63, risk appetite down 6 to 56 (2 months to M3)",
    );
    const cells = withTrends.slice(withTrends.indexOf('id="trends"'));
    assert.match(cells, /63<\/span>/);
    assert.match(cells, /-27(<!-- -->)? over (<!-- -->)?2(<!-- -->)? mo/);
    assert.equal(summaryAnswer(html, "How have the two scores moved over the past year?"), undefined, "no series, no answer");
  });

  /* With the published inputs, the answer is what it was before the inputs joined the panel. */
  it("lines: the lines in force, in the words of the panel's defaults line", () => {
    const { thresholds } = model.assessment;
    assert.equal(
      summaryAnswer(withTrends, LINES_QUESTION),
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
    assert.match(answer ?? "", /^(Freezing|Cloudy|Stormy|Sunny) (either way|instead of (Freezing|Cloudy|Stormy|Sunny)): without the recession warning gauge, risk appetite would (still )?be \d+\.$/);
    assert.match(markup, /id="input-choice-result"/, "the panel is open, its boxes rendered");
  });

  /* The summary is the one place the count prints: the timeline under it carried a
     "Changes in conditions" card with the same sentence until 2026-10-14. */
  it("past months: the change count, printed once", () => {
    const answer = summaryAnswer(withTrends, "What was the guidance in an earlier month?");
    assert.ok(answer && /^Conditions (held through all|changed (once|\d+ times) in) (of )?the last \d+ months$/.test(answer), answer);
    const timeline = withTrends.slice(withTrends.indexOf('id="regime-timeline"'));
    assert.ok(!timeline.includes(answer), "the timeline under it does not repeat it");
  });

  it("the reference cycle and the zero-rate habits name what the table holds", () => {
    assert.match(summaryAnswer(withTrends, "Which past cycle is this most like?") ?? "", /^Q\d \d{4}: [a-z]/);
    const habits = summaryAnswer(withTrends, "Which zero-rate habits should we check for?") ?? "";
    assert.match(habits, /^Habits in \w+ areas: /);
    const fossil = withTrends.slice(withTrends.indexOf('id="fossil-record"'));
    const domains = [...fossil.matchAll(/<td class="py-3 pr-3 font-semibold[^"]*">([^<]+)<\/td>/g)].flatMap((match) =>
      match[1] === undefined ? [] : [match[1]],
    );
    assert.ok(domains.length > 0);
    for (const domain of domains) assert.ok(habits.toLowerCase().includes(domain.toLowerCase()), domain);
  });
});

describe("/signals what-changed table and rails", () => {
  it("gives the short-term rate a reason like every other row, not a bare dash", () => {
    const row = html.slice(html.indexOf('data-signal="baseRate"'), html.indexOf("</tr>", html.indexOf('data-signal="baseRate"')));
    assert.match(row, /Rates are the biggest single input to funding pressure/);
    assert.doesNotMatch(row, /<td[^>]*><span class="text-slate-500">—<\/span><\/td>\s*$/);
  });

});
