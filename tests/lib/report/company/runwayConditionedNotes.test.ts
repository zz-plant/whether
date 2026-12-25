import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { RUNWAY_BAND_OPTIONS } from "../../../../lib/report/company/operatorRunway";
import {
  buildCommitmentImpact, buildRunwayConditionedNotes, describeProfileRunway, resolveRunwayForNotes } from "../../../../lib/report/company/runwayConditionedNotes";
import { netMonthlyBurnUsd, resolveProfileRunway, resolveProfileRunwayMonths } from "../../../../lib/operatorProfile";
import { formatMonthAfter } from "../../../../lib/timeMachine/monthFormatting";

describe("runway-conditioned notes", () => {
  it("renders nothing when no runway is given", () => {
    assert.deepEqual(buildRunwayConditionedNotes({ regime: "DEFENSIVE" }), []);
    assert.deepEqual(buildRunwayConditionedNotes({ regime: "DEFENSIVE", runwayMonths: 0 }), []);
    assert.deepEqual(
      buildRunwayConditionedNotes({ regime: "DEFENSIVE", runwayMonths: Number.NaN }),
      [],
    );
  });

  it("prioritizes burn, raise, and hiring at critical runway", () => {
    const notes = buildRunwayConditionedNotes({ regime: "DEFENSIVE", runwayMonths: 5 });
    assert.deepEqual(
      notes.map((note) => note.area),
      ["burn-discipline", "capital-raising", "hiring"],
    );
    const [firstNote] = notes;
    assert.ok(firstNote);
    assert.match(firstNote.note, /With 5 months of runway/);
  });

  const raiseNote = (input: Parameters<typeof buildRunwayConditionedNotes>[0]) =>
    buildRunwayConditionedNotes(input).find((note) => note.area === "capital-raising")?.note ?? "";

  it("does not tell a company with weeks of cash that a raise will land in time", () => {
    const note = raiseNote({ regime: "SCARCITY", runwayMonths: 0.5 });
    assert.match(note, /a new raise is unlikely to close in time/);
    assert.match(note, /a sale and an orderly shutdown/);
    assert.doesNotMatch(note, /started this quarter/);
    // From three months a process can still land, and the note says when it can't.
    assert.match(raiseNote({ regime: "SCARCITY", runwayMonths: 3 }), /started this quarter/);
    // A band is a range, so it can't say the reader is under three months. It names the limit.
    const band = raiseNote({ regime: "SCARCITY", runwayMonths: 4, runwayPhrase: "less than 6 months", runwayIsExact: false });
    assert.match(band, /Under about three months, one is unlikely to close in time/);
    // Under three months is about the figure, and a band's representative figure isn't one.
    const lowBand = raiseNote({ regime: "SCARCITY", runwayMonths: 2, runwayPhrase: "less than 6 months", runwayIsExact: false });
    assert.match(lowBand, /started this quarter/);
  });

  it("reads no long runway as room when filed debt is over the cash", () => {
    const owing = buildRunwayConditionedNotes({ regime: "SCARCITY", runwayMonths: 30, debtLimitsRunway: true });
    for (const { note } of owing) assert.doesNotMatch(note, /matter more than cash|you can choose when to raise/);
    const [firstOwing] = owing;
    assert.ok(firstOwing);
    assert.match(firstOwing.note, /30 months of runway before the debt on file, you can follow the guidance as written/);
    assert.ok(!buildRunwayConditionedNotes({ regime: "EXPANSION", runwayMonths: 30, debtLimitsRunway: true }).some((note) => note.area === "expansion-bets"));
    // Debt changes nothing about a short runway's notes.
    assert.deepEqual(
      buildRunwayConditionedNotes({ regime: "SCARCITY", runwayMonths: 5, debtLimitsRunway: true }),
      buildRunwayConditionedNotes({ regime: "SCARCITY", runwayMonths: 5 }),
    );
    const impact = buildCommitmentImpact({
      regime: "SCARCITY",
      area: "burn-discipline",
      runwayMonths: 40,
      netMonthlyBurnUsd: 100_000,
      newMonthlyCostUsd: 10_000,
      debtLimitsRunway: true,
    });
    assert.doesNotMatch(impact?.noteAfter ?? "", /matter more than cash/);
    assert.equal(impact?.bandChange, null);
  });

  it("does not talk to a bootstrapped company about raising", () => {
    for (const runwayMonths of [0.5, 5, 9, 18, 30]) {
      const notes = buildRunwayConditionedNotes({ regime: "SCARCITY", runwayMonths, selfFunded: true });
      for (const { note } of notes) {
        assert.doesNotMatch(note, /raise process|raise planning|when to raise|a (?:new )?raise\b/i, `${runwayMonths} months: ${note}`);
      }
    }
    assert.match(raiseNote({ regime: "SCARCITY", runwayMonths: 5, selfFunded: true }), /what customers owe you or would pay early/);
    assert.match(raiseNote({ regime: "SCARCITY", runwayMonths: 0.5, selfFunded: true }), /a sale and an orderly shutdown/);
    assert.match(raiseNote({ regime: "SCARCITY", runwayMonths: 9, selfFunded: true }), /how early customers pay/);
    assert.equal(raiseNote({ regime: "SCARCITY", runwayMonths: 30, selfFunded: true }), "");
  });

  it("computes the burn-cut extension from the operator's own months, and names the dollars", () => {
    const notes = buildRunwayConditionedNotes({
      regime: "SCARCITY",
      runwayMonths: 9,
      netMonthlyBurnUsd: 150_000,
    });
    const burnNote = notes.find((note) => note.area === "burn-discipline");
    assert.ok(burnNote);
    assert.match(burnNote.note, /\$150k\/month of net burn/);
    assert.match(burnNote.note, /10% cut in net burn \(\$15k\/month\) adds about 1\.0 months of cushion/);
  });

  it("does no burn arithmetic when revenue covers spending", () => {
    const notes = buildRunwayConditionedNotes({ regime: "SCARCITY", runwayMonths: 9, netMonthlyBurnUsd: -20_000 });
    assert.doesNotMatch(notes.map((note) => note.note).join(" "), /adds about/);
  });

  it("adds the favorable-window clause to the raise note only in EXPANSION", () => {
    const expansion = buildRunwayConditionedNotes({ regime: "EXPANSION", runwayMonths: 9 });
    const defensive = buildRunwayConditionedNotes({ regime: "DEFENSIVE", runwayMonths: 9 });
    const expansionRaise = expansion.find((note) => note.area === "capital-raising");
    const defensiveRaise = defensive.find((note) => note.area === "capital-raising");
    assert.ok(expansionRaise);
    assert.ok(defensiveRaise);
    assert.match(expansionRaise.note, /though good conditions help/);
    assert.doesNotMatch(defensiveRaise.note, /good conditions/);
  });

  it("keeps adequate runway canonical: act on the printed guidance", () => {
    const notes = buildRunwayConditionedNotes({ regime: "VOLATILE", runwayMonths: 14 });
    assert.equal(notes.length, 1);
    const [only] = notes;
    assert.ok(only);
    assert.match(only.note, /follow the guidance as written/);
    assert.doesNotMatch(only.note, /pausing hiring protects the cash|raise planning belongs|binding constraint/);
  });

  it("marks long runway as non-binding and preserves raise discipline in tightening regimes", () => {
    const defensive = buildRunwayConditionedNotes({ regime: "SCARCITY", runwayMonths: 24 });
    const [firstDefensive] = defensive;
    assert.ok(firstDefensive);
    assert.match(firstDefensive.note, /the pauses matter more than cash this week/);
    assert.ok(defensive.some((note) => note.area === "capital-raising"));

    const expansion = buildRunwayConditionedNotes({ regime: "EXPANSION", runwayMonths: 24 });
    assert.ok(!expansion.some((note) => note.area === "capital-raising"));
  });

  it("caps output at three notes for one-screen discipline", () => {
    const notes = buildRunwayConditionedNotes({
      regime: "SCARCITY",
      runwayMonths: 4,
      netMonthlyBurnUsd: 80_000,
    });
    assert.ok(notes.length <= 3);
  });

  it("states consequences only: no directives and no alternate re-open conditions", () => {
    // The CR contract: notes add the operator's cash position, not a second
    // corridor. A note that directs ("check it first") or conditions ("until
    // runway clears a year") replaces canonical action/threshold semantics.
    const directivePatterns =
      /act on first|check it first|belongs on|until runway clears|keep raise discipline|spend attention|is the window to spend/i;
    for (const regime of ["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"] as const) {
      for (const runwayMonths of [4, 9, 14, 24]) {
        const notes = buildRunwayConditionedNotes({
          regime,
          runwayMonths,
          netMonthlyBurnUsd: 100_000,
        });
        for (const note of notes) {
          assert.doesNotMatch(
            note.note,
            directivePatterns,
            `${regime} @ ${runwayMonths}mo (${note.area}) directs instead of explaining: ${note.note}`,
          );
        }
      }
    }
  });

  it("branches on the runway bands' own boundaries, so a band lands on the note its label names", () => {
    /* The notes branched at 6 / 12 / 18 and the bands at 6 / 12 / 24, so
       "12–24 mo — Follow the guidance" produced "runway is not what limits you". */
    const firstNote = (band: (typeof RUNWAY_BAND_OPTIONS)[number]["key"]) => {
      const runway = resolveRunwayForNotes({ band });
      assert.ok(runway);
      return buildRunwayConditionedNotes({ regime: "VOLATILE", ...runway })[0]?.note ?? "";
    };
    assert.match(firstNote("critical"), /cash is what limits you/);
    assert.match(firstNote("tight"), /a raise is where you have the least slack/);
    assert.match(firstNote("balanced"), /follow the guidance as written/);
    assert.match(firstNote("abundant"), /the pauses matter more than cash/);
    for (const option of RUNWAY_BAND_OPTIONS) {
      const runway = resolveRunwayForNotes({ band: option.key });
      const notes = buildRunwayConditionedNotes({ regime: "DEFENSIVE", ...runway! });
      assert.ok(notes.length > 0, `band ${option.label} produces no note`);
    }
  });

  it("states a band as its range and never invents a figure or burn arithmetic for it", () => {
    const band = resolveRunwayForNotes({ band: "balanced" });
    assert.deepEqual(band, { runwayMonths: 18, runwayPhrase: "12–24 months", runwayIsExact: false });
    const notes = buildRunwayConditionedNotes({ regime: "SCARCITY", ...band!, netMonthlyBurnUsd: 200_000 });
    const text = notes.map((note) => note.note).join(" ");
    assert.match(text, /With 12–24 months of runway/);
    assert.doesNotMatch(text, /18 months|burn cut adds|cut adds about/);

    const critical = buildRunwayConditionedNotes({ regime: "SCARCITY", ...resolveRunwayForNotes({ band: "critical" })!, netMonthlyBurnUsd: 200_000 });
    assert.doesNotMatch(critical.map((note) => note.note).join(" "), /adds about/, "burn math needs a real figure");
  });

  it("prefers an entered figure over the band, and reads nothing from the default", () => {
    assert.deepEqual(resolveRunwayForNotes({ exactMonths: 14, band: "abundant" }), {
      runwayMonths: 14,
      runwayPhrase: "14 months",
      runwayIsExact: true,
    });
    assert.equal(resolveRunwayForNotes({ band: null }), null);
    assert.equal(resolveRunwayForNotes({ exactMonths: 0, band: null }), null);
  });
});

describe("buildCommitmentImpact", () => {
  it("reads a bootstrapped company's note at the runway a commitment leaves it", () => {
    const impact = buildCommitmentImpact({
      regime: "SCARCITY",
      area: "capital-raising",
      runwayMonths: 13,
      netMonthlyBurnUsd: 100_000,
      newMonthlyCostUsd: 150_000,
      selfFunded: true,
    });
    assert.match(impact?.noteAfter ?? "", /revenue as your funding/);
  });

  it("holds cash constant: runway after is runway times net burn over net burn plus cost", () => {
    const impact = buildCommitmentImpact({
      regime: "SCARCITY", area: "hiring", runwayMonths: 13, netMonthlyBurnUsd: 250_000, newMonthlyCostUsd: 40_000,
    });
    assert.ok(impact);
    assert.equal(impact.runwayAfter, 11.2);
    assert.deepEqual(impact.bandChange, { from: "12–24 mo", to: "6–12 mo" });
    assert.match(impact.summary, /from 13 to 11\.2 months/);
  });

  it("counts against spend less revenue, not spend: the 2026-10-01 overstatement", () => {
    /* 12 months, $200k spend, $150k revenue: $600k of cash burning $50k a month.
       A $20k-a-month hire leaves 600 / 70 = 8.6 months. Dividing by spend, as
       the commitment test did, printed 10.9. */
    const profile = { version: 1 as const, runwayMonths: 12, monthlyBurnUsd: 200_000, monthlyRevenueUsd: 150_000 };
    const impact = buildCommitmentImpact({
      regime: "DEFENSIVE",
      area: "hiring",
      runwayMonths: resolveProfileRunwayMonths(profile),
      netMonthlyBurnUsd: netMonthlyBurnUsd(profile),
      newMonthlyCostUsd: 20_000,
    });
    assert.equal(impact?.runwayAfter, 8.6);
  });

  it("quotes the note the guidance already carries at the runway after, for that area", () => {
    const impact = buildCommitmentImpact({
      regime: "SCARCITY", area: "hiring", runwayMonths: 13, netMonthlyBurnUsd: 250_000, newMonthlyCostUsd: 40_000,
    });
    const expected = buildRunwayConditionedNotes({ regime: "SCARCITY", runwayMonths: 11.2, netMonthlyBurnUsd: 290_000 })
      .find((note) => note.area === "hiring")?.note;
    assert.equal(impact?.noteAfter, expected);
  });

  it("names no band change when the runway stays in its band", () => {
    const impact = buildCommitmentImpact({
      regime: "EXPANSION", area: "burn-discipline", runwayMonths: 30, netMonthlyBurnUsd: 100_000, newMonthlyCostUsd: 10_000,
    });
    assert.equal(impact?.bandChange, null);
    assert.doesNotMatch(impact?.summary ?? "", /moves you/);
  });

  it("answers a company whose revenue covers spending from its cash", () => {
    const covered = buildCommitmentImpact({
      regime: "VOLATILE", area: "hiring", netMonthlyBurnUsd: -30_000, cashUsd: 400_000, newMonthlyCostUsd: 20_000,
    });
    assert.equal(covered?.runwayAfter, null);
    assert.match(covered?.summary ?? "", /still covers spending at \$20k more a month, and cash keeps growing by about \$10k a month/);

    const tipped = buildCommitmentImpact({
      regime: "VOLATILE", area: "hiring", netMonthlyBurnUsd: -30_000, cashUsd: 400_000, newMonthlyCostUsd: 50_000,
    });
    assert.equal(tipped?.runwayAfter, 20);
    assert.match(tipped?.summary ?? "", /you would burn \$20k a month, and \$400k of cash lasts about 20 months/);
  });

  it("states figures whose arithmetic adds up, and words a runway past ten years", () => {
    // $1k of surplus and a $1,400 commitment printed "At $1k more a month you would burn $400 a month, and
    // $500k of cash lasts about 1250 months".
    const tipped = buildCommitmentImpact({
      regime: "DEFENSIVE", area: "hiring", netMonthlyBurnUsd: -1_000, cashUsd: 500_000, newMonthlyCostUsd: 1_400,
    });
    assert.equal(
      tipped?.summary,
      "Revenue covers spending today. At $1.4k more a month you would burn $400 a month, and $500k of cash lasts more than 10 years.",
    );
    // A commitment that leaves cents of burn printed "$0 a month" and 1,250,000 months: it holds level.
    const level = buildCommitmentImpact({
      regime: "DEFENSIVE", area: "hiring", netMonthlyBurnUsd: -1_000, cashUsd: 500_000, newMonthlyCostUsd: 1_000.4,
    });
    assert.match(level?.summary ?? "", /with nothing left over, so cash stays flat/);

    // Cash $5M at $10k of net burn is 500 months.
    const long = buildCommitmentImpact({
      regime: "EXPANSION", area: "burn-discipline", runwayMonths: 500, netMonthlyBurnUsd: 10_000, newMonthlyCostUsd: 5_000,
    });
    assert.equal(long?.summary, "At $5k more a month, runway stays more than 10 years.");
    assert.match(long?.noteAfter ?? "", /^With more than 10 years of runway/);
    const shortened = buildCommitmentImpact({
      regime: "EXPANSION", area: "burn-discipline", runwayMonths: 500, netMonthlyBurnUsd: 10_000, newMonthlyCostUsd: 40_000,
    });
    assert.equal(shortened?.summary, "At $40k more a month, runway goes from more than 10 years to 100 months.");
    assert.equal(
      describeProfileRunway({ basis: "cash", months: 500, cashUsd: 5_000_000, netBurnUsd: 10_000 }, new Date(2026, 9, 1, 12)),
      "Net burn is $10k a month (spend less revenue), so $5M lasts more than 10 years.",
    );
  });

  it("names the month the cash runs out when the caller passes today", () => {
    /* Founders plan a raise by calendar quarter, so the impact carries the month
       as well as the months: 18 months of runway at $100k of net burn, a $20k
       commitment, 15 months after. */
    const now = new Date(2026, 11, 13, 12);
    const impact = buildCommitmentImpact({
      regime: "SCARCITY", area: "hiring", runwayMonths: 18, netMonthlyBurnUsd: 100_000, newMonthlyCostUsd: 20_000, now,
    });
    assert.equal(impact?.runwayAfter, 15);
    assert.deepEqual(impact?.cashOut, {
      before: formatMonthAfter(now, 18),
      after: formatMonthAfter(now, 15),
    });
    // The sentence still counts months; the date is its own field, so the two do not repeat.
    assert.doesNotMatch(impact?.summary ?? "", /instead of/);

    // Without today there is no date to name, and past a decade a month is not a useful unit.
    const undated = buildCommitmentImpact({
      regime: "SCARCITY", area: "hiring", runwayMonths: 18, netMonthlyBurnUsd: 100_000, newMonthlyCostUsd: 20_000,
    });
    assert.equal(undated?.cashOut, null);
    const long = buildCommitmentImpact({
      regime: "EXPANSION", area: "burn-discipline", runwayMonths: 200, netMonthlyBurnUsd: 10_000, newMonthlyCostUsd: 1_000, now,
    });
    assert.equal(long?.cashOut, null);
  });

  it("returns nothing rather than a guess when a figure is missing or not positive", () => {
    assert.equal(buildCommitmentImpact({ regime: "SCARCITY", area: "hiring", runwayMonths: 13, netMonthlyBurnUsd: 250_000 }), null);
    assert.equal(buildCommitmentImpact({ regime: "SCARCITY", area: "hiring", runwayMonths: 0, netMonthlyBurnUsd: 250_000, newMonthlyCostUsd: 1 }), null);
    assert.equal(buildCommitmentImpact({ regime: "SCARCITY", area: "hiring", runwayMonths: 13, netMonthlyBurnUsd: Number.NaN, newMonthlyCostUsd: 1 }), null);
    // Revenue covers spending but no cash was given: there is nothing to count.
    assert.equal(buildCommitmentImpact({ regime: "SCARCITY", area: "hiring", netMonthlyBurnUsd: -5_000, newMonthlyCostUsd: 1 }), null);
  });
});

describe("describeProfileRunway: the runway as a finance lead would say it", () => {
  const now = new Date("2026-10-01T12:00:00Z");

  it("works runway out from cash and net burn, and dates the month it runs out", () => {
    const runway = resolveProfileRunway({ version: 1, cashUsd: 2_100_000, monthlyBurnUsd: 200_000, monthlyRevenueUsd: 50_000 });
    assert.ok(runway);
    assert.equal(
      describeProfileRunway(runway, now),
      "Net burn is $150k a month (spend less revenue), so $2.1M lasts about 14 months, to about Dec 2027.",
    );
  });

  it("dates a typed runway without claiming to know the cash", () => {
    assert.equal(describeProfileRunway({ basis: "entered", months: 9 }, now), "9 months of runway lasts to about Jul 2027.");
  });

  it("says cash is not running down when revenue covers spending", () => {
    const runway = resolveProfileRunway({ version: 1, cashUsd: 300_000, monthlyBurnUsd: 80_000, monthlyRevenueUsd: 95_000 });
    assert.ok(runway);
    assert.equal(
      describeProfileRunway(runway, now),
      "Revenue covers spending, with $15k a month left over, so cash isn't running down.",
    );
  });

  it("does not date a typed runway that revenue already covers", () => {
    // "14 months of runway lasts to about Dec 2027" printed here, beside a planner that said there was no runway.
    const runway = resolveProfileRunway({ version: 1, runwayMonths: 14, monthlyBurnUsd: 100_000, monthlyRevenueUsd: 120_000 });
    assert.ok(runway);
    assert.equal(
      describeProfileRunway(runway, now),
      "Revenue covers spending, with $20k a month left over, so cash isn't running down.",
    );
  });
});
