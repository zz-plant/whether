import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { WhatChangedSection } from "../../../../app/components/home/WhatChangedSection";
import { compositeSignalScales } from "../../../../lib/report/wording/signalTranslations";
import type { SignalChangeRow } from "../../../../lib/report/home/homeSectionModel";
import { comparisonBasis } from "../../../../lib/report/changes/comparisonBasis";

/*
 * The four signals were drawn twice on the homepage — once as the hero's
 * "Why this call" cells and again beside the actions — and neither drawing
 * said what the score was judged against without the reader opening a
 * disclosure. They are one table now, and each row carries the three things
 * that make a score actionable: where it is, where it was, and where its
 * lines are.
 *
 * The plain-language layer travels with it: a composite score is the one
 * number on the page with no unit, so it keeps the scale direction and what
 * the score means at its level (docs/agents/lessons/tests-and-copy-rules.md, "Who the copy is written for").
 */
const rows: SignalChangeRow[] = [
  {
    key: "tightness",
    label: "Funding pressure",
    value: 64,
    valueLabel: "64",
    previous: 61,
    previousLabel: "61",
    delta: 3,
    increaseIsPositive: false,
    scaleLabel: "moderate",
    lines: [{ kind: "pause", value: 76 }, { kind: "callChange", value: 70 }],
  },
  {
    key: "curveSlope",
    label: "Long vs. short rates",
    value: 0.45,
    valueLabel: "0.45%",
    previous: 0.5,
    previousLabel: "0.50%",
    delta: -0.05,
    increaseIsPositive: true,
  },
];

describe("the changed-signals table", () => {
  const html = renderToStaticMarkup(
    <WhatChangedSection rows={rows} lead="The scores moved toward tighter money this week." comparisonUnavailable={false} />,
  );

  it("opens a score's evidence from its ladder as well as its name", () => {
    /* The ladder read as something to press and did nothing (2026-11-03). */
    /* Attribute order is the renderer's; another file mocks next/link and changes it. */
    assert.match(html, /<a(?=[^>]*\btabindex="-1")(?=[^>]*\bhref="\/signals#tightness")[^>]*><figure[^>]*data-score-ladder/);
  });

  it("draws every signal once, in one table", () => {
    assert.equal((html.match(/data-signal=/g) ?? []).length, rows.length);
    assert.equal((html.match(/data-testid="what-changed-table"/g) ?? []).length, 1);
  });

  it("puts last week, this week and the lines on one row", () => {
    const row = html.slice(html.indexOf('data-signal="tightness"'), html.indexOf('data-signal="curveSlope"'));
    assert.match(row, /Funding pressure/);
    assert.match(row, /61/, "last week's reading");
    assert.match(row, /64/, "this week's");
    // The ladder's key names the line; its tick carries only the number.
    const text = row.replace(/<[^>]+>/g, "");
    assert.match(text, /Pause 76/, "and the line it is judged against");
  });

  it("keeps the scale direction on a composite score and not on a market input", () => {
    const tightnessRow = html.slice(html.indexOf('data-signal="tightness"'), html.indexOf('data-signal="curveSlope"'));
    const curveRow = html.slice(html.indexOf('data-signal="curveSlope"'));
    assert.ok(tightnessRow.includes(compositeSignalScales.tightness.directionLabel));
    assert.ok(!curveRow.includes(compositeSignalScales.tightness.directionLabel));
    assert.match(curveRow, /Counts toward both scores\./, "an input that feeds the scores says so");
  });

  it("explains its terms in the rows rather than sending a stranger to a glossary", () => {
    assert.ok(!html.includes('href="/glossary"'));
  });

  it("draws no move at all when there was no comparison", () => {
    const degraded = renderToStaticMarkup(
      <WhatChangedSection rows={rows} lead="There's no earlier week to compare with." comparisonUnavailable />,
    );
    assert.match(degraded, /no earlier week to compare/);
    // The lead says it once; a row saying "No change." would be the manufactured-stable claim.
    const body = degraded.slice(degraded.indexOf('data-signal="tightness"'));
    assert.doesNotMatch(body, /data-move-meaning|No change|No real change/, "a missing comparison is not a flat one");
    assert.doesNotMatch(body, /Last week: /, "and no hollow dot or earlier value to name");
  });
});

/*
 * Each row opens on what the move means in everyday words (2026-11-03). The
 * column of from-chips ("from 61 ↗") beside the ladder told a reader without
 * macro background a number, not what it did for them, and repeated the
 * ladder's own hollow-dot key. The numbers stay, second.
 */
describe("each row leads with what the move means", () => {
  const html = renderToStaticMarkup(
    <WhatChangedSection rows={rows} comparisonUnavailable={false} basis={comparisonBasis({ label: "Sep 29" })} />,
  );
  const rowOf = (key: string) => {
    const start = html.indexOf(`data-signal="${key}"`);
    const next = html.indexOf("data-signal=", start + 1);
    return html.slice(start, next === -1 ? undefined : next);
  };

  it("puts the sentence under the signal's name, ahead of its areas, its fold and its numbers", () => {
    const row = rowOf("tightness");
    const meaning = row.indexOf("Money got slightly harder to raise.");
    assert.ok(meaning > row.indexOf("Funding pressure"), "after the name");
    assert.ok(meaning < row.indexOf("Affects"), "before the areas it affects");
    assert.ok(meaning < row.indexOf("What the score means"), "before the fold");
    assert.ok(meaning < row.indexOf("Sep 29: 61"), "before the earlier reading, which the ladder keeps");
  });

  it("keeps a market input's numbers beside it, this week's then the earlier one", () => {
    const row = rowOf("curveSlope");
    const text = row.replace(/<[^>]+>/g, " ");
    assert.ok(text.includes("Long-term rates moved slightly closer to short-term."), text);
    assert.ok(text.indexOf("0.45%") < text.indexOf("Sep 29: 0.50%"), text);
  });

  it("no longer prints a from-chip or a column for it", () => {
    assert.doesNotMatch(html, /→ this week/);
    assert.ok(!html.includes(">from<"), "the chip's word");
    assert.equal((html.match(/<th scope="col"/g) ?? []).length, 2, "the signal and where it stands");
  });

  it("does not open the compact table on a score whose move is too small to say", () => {
    const score = rows.find((row) => row.key === "tightness");
    assert.ok(score);
    const compact = renderToStaticMarkup(
      <WhatChangedSection
        compact
        comparisonUnavailable={false}
        rows={[
          { ...score, value: 90, valueLabel: "90", delta: 0, previous: 90, previousLabel: "90", saturatedPressure: 99 },
          { ...score, key: "riskAppetite", label: "Risk appetite", value: 51, valueLabel: "51", delta: -2, previous: 53, previousLabel: "53", increaseIsPositive: true },
        ]}
      />,
    );
    assert.ok(compact.indexOf('data-signal="tightness"') < compact.indexOf('data-signal="riskAppetite"'), "the page's own order holds");
    assert.ok(compact.includes("No real change."));
  });
});


describe("month-end context beside weekly changes", () => {
  const points = [
    { label: "Jul 31, 2026", value: 44 },
    { label: "Aug 31, 2026", value: 51 },
    { label: "Sep 30, 2026", value: 61 },
  ];

  it("keeps score histories on the same stated scale and dates their observations", () => {
    const baseRow = rows[0];
    assert.ok(baseRow);
    const html = renderToStaticMarkup(
      <WhatChangedSection rows={[...rows, { ...baseRow, key: "riskAppetite", label: "Risk appetite", increaseIsPositive: true }]} comparisonUnavailable={false}
        history={{ tightness: points, riskAppetite: points }} historyCaveat="Earlier scores use fewer inputs." />,
    );
    assert.equal((html.match(/Month-end · 0–100/g) ?? []).length, 2);
    assert.match(html, /3 readings from Jul 31, 2026 to Sep 30, 2026, ranging 0–100/);
    assert.match(html, /Earlier scores use fewer inputs/);
  });

  it("does not fabricate a trace or a history caveat when observations are missing", () => {
    const html = renderToStaticMarkup(
      <WhatChangedSection rows={rows} comparisonUnavailable history={{ tightness: points.slice(0, 2) }}
        historyCaveat="Earlier scores use fewer inputs." />,
    );
    assert.doesNotMatch(html, /Month-end · 0–100|Earlier scores use fewer inputs/);
  });
});

describe("input history small multiples", () => {
  const series = [
    { key: "VIX_INDEX", label: "Volatility (VIX)", points: [
      { label: "Oct 8", value: 15.4 }, { label: "Oct 15", value: 16.5 }, { label: "Oct 22", value: 19.0 },
    ] },
    { key: "CPI_YOY", label: "Inflation (CPI)", points: [
      { label: "Aug 1", value: 3.35 }, { label: "Sep 1", value: 3.72 }, { label: "Oct 1", value: 3.9 },
    ] },
  ];

  it("draws one autoscaled sparkline per input with three or more readings", () => {
    const html = renderToStaticMarkup(
      <WhatChangedSection rows={rows} comparisonUnavailable inputHistory={series} />,
    );
    assert.equal((html.match(/data-testid="input-history-grid"/g) ?? []).length, 1);
    assert.match(html, /Volatility \(VIX\)/);
    assert.match(html, /Inflation \(CPI\)/);
    assert.match(html, /Range 15.4–19/);
    assert.match(html, /Range 3.35–3.9/);
    assert.equal((html.match(/trailing ~90 days/g) ?? []).length, 2);
  });

  it("renders nothing when every series is too short to draw", () => {
    const short = series.map((entry) => ({ ...entry, points: entry.points.slice(0, 2) }));
    const html = renderToStaticMarkup(
      <WhatChangedSection rows={rows} comparisonUnavailable inputHistory={short} />,
    );
    assert.doesNotMatch(html, /data-testid="input-history-grid"|trailing ~90 days/);
  });

  it("renders nothing when no input history is supplied", () => {
    const html = renderToStaticMarkup(<WhatChangedSection rows={rows} comparisonUnavailable />);
    assert.doesNotMatch(html, /data-testid="input-history-grid"|Inputs over the last/);
  });
});

describe("compact homepage evidence", () => {
  it("puts a changed composite first while retaining unchanged score lines and current inputs", () => {
    const score = rows.find((row) => row.key === "tightness");
    const input = rows.find((row) => row.key === "curveSlope");
    assert.ok(score);
    assert.ok(input);
    const compactRows: SignalChangeRow[] = [
      { ...score, delta: 0, previous: 64 },
      { ...score, key: "riskAppetite", label: "Risk appetite", value: 52, valueLabel: "52", delta: -4, increaseIsPositive: true },
      input,
    ];
    const html = renderToStaticMarkup(<WhatChangedSection rows={compactRows} compact comparisonUnavailable={false} />);
    assert.ok(html.indexOf('data-signal="riskAppetite"') < html.indexOf('data-signal="tightness"'));
    assert.match(html, /data-signal="tightness"[\s\S]*?Pause/);
    assert.match(html, /data-signal="curveSlope"[\s\S]*?0.45%/);
    assert.doesNotMatch(html, /Counts toward both scores/);
  });

  it("folds supporting histories, and can restore their shared open state", () => {
    const props = { rows, compact: true, comparisonUnavailable: false,
      history: { tightness: [{ label: "Jul", value: 40 }, { label: "Aug", value: 50 }, { label: "Sep", value: 64 }] } };
    const closed = renderToStaticMarkup(<WhatChangedSection {...props} />);
    assert.match(closed, /<details[^>]*><summary[^>]*>Score history and market inputs/);
    assert.doesNotMatch(closed, /<details[^>]*open/);
    const open = renderToStaticMarkup(<WhatChangedSection {...props} historyOpen />);
    assert.match(open, /<details[^>]*open=""/);
    assert.match(open, /Funding pressure, month-end history/);
  });
});
