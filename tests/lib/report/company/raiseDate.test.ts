import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildCopiedRunwayPlanQuery, buildSharedRunwayPlanQuery, isSamePlan, readSharedRunwayPlan } from "../../../../app/operate/components/runwayPlanLink";
import {
  EMPTY_OPERATOR_PROFILE,
  parseOperatorProfile,
  profileCashAsOf,
  resolveProfileRunwayMonths,
  setOperatorProfileField,
  type OperatorProfile,
} from "../../../../lib/operatorProfile";
import { buildCanonicalBoundedDecisionRules } from "../../../../lib/report/decisions/boundedDecisionRules";
import { describeHiresAgainstRaise, describePastHolds, describeRaiseDate, pastHoldMonths, resolveRaiseLine } from "../../../../lib/report/company/raiseDate";
import { dateAfterMonths, monthsElapsed } from "../../../../lib/timeMachine/monthFormatting";
import { getTimeMachineRegimeSeries } from "../../../../lib/timeMachine/timeMachineCache";

/* The Series A company the plan was written on: $3.5M, spending $210k a month and earning $50k. */
const entered = new Date(2026, 11, 23, 12);
const company = (cashUsd: number, on: Date, rest: Partial<OperatorProfile> = {}): OperatorProfile => ({
  ...setOperatorProfileField(EMPTY_OPERATOR_PROFILE, "cashUsd", cashUsd, on),
  monthlyBurnUsd: 210_000,
  monthlyRevenueUsd: 50_000,
  ...rest,
});
const raise = (profile: OperatorProfile, now: Date, held = false) => {
  const asOf = profileCashAsOf(profile, now);
  const runwayMonths = resolveProfileRunwayMonths(profile);
  assert.ok(runwayMonths !== undefined);
  return describeRaiseDate({ runwayMonths, line: resolveRaiseLine(profile), asOf, elapsedMonths: monthsElapsed(asOf, now), now, held });
};

describe("the date to start raising by", () => {
  it("is the month 12 months of runway are left, and says what that leaves", () => {
    const { due, headline, leaves, hold } = raise(company(3_500_000, entered), entered);
    assert.equal(due, false);
    assert.equal(headline, "Start raising by October 2027.");
    assert.equal(leaves, "That leaves 6 months to close and 6 months of cash when the money arrives.");
    assert.equal(hold, null);
  });

  it("holds still a month later with cash down as planned, whatever day it is opened", () => {
    for (const later of [1, 2, 5, 8]) {
      const day = dateAfterMonths(entered, later);
      const spent = company(3_500_000 - 160_000 * later, day);
      assert.equal(raise(spent, day).headline, "Start raising by October 2027.", `${later} months on, cash retyped`);
    }
  });

  it("holds still when the saved figures are opened later and nobody has retyped the cash", () => {
    const saved = parseOperatorProfile(JSON.parse(JSON.stringify(company(3_500_000, entered))));
    for (const day of [new Date(2026, 11, 31), new Date(2027, 2, 9), new Date(2027, 8, 30)]) {
      assert.equal(raise(saved, day).headline, "Start raising by October 2027.", day.toDateString());
    }
    assert.equal(raise(saved, new Date(2027, 9, 2)).headline, "Start raising this month.");
    assert.equal(raise(saved, new Date(2027, 10, 1)).headline, "Start raising now.");
  });

  it("travels in a copied link with the day of its cash", () => {
    const query = buildSharedRunwayPlanQuery(company(3_500_000, entered), null);
    assert.match(query, /asOf=2026-12-23/);
    const opened = { ...EMPTY_OPERATOR_PROFILE, ...readSharedRunwayPlan(new URLSearchParams(query)).profile };
    assert.equal(raise(opened, new Date(2027, 3, 2)).headline, "Start raising by October 2027.");
    assert.equal(readSharedRunwayPlan(new URLSearchParams("cash=100&asOf=2026-02-31")).profile.cashAsOf, undefined, "no such day");
    assert.deepEqual(readSharedRunwayPlan(new URLSearchParams("asOf=2026-12-23")).profile, {}, "a day with no cash dates nothing");
  });

  it("travels in a link copied from figures saved before they had a day, as the day they were last saved", () => {
    const { cashAsOf: _none, ...saved } = company(3_500_000, entered);
    const copied = new Date(2027, 1, 10, 12);
    const query = buildCopiedRunwayPlanQuery(saved, null, profileCashAsOf(saved, copied));
    assert.match(query, /asOf=2026-12-23/);
    const opened = { ...EMPTY_OPERATOR_PROFILE, ...readSharedRunwayPlan(new URLSearchParams(query)).profile };
    assert.equal(raise(saved, copied).headline, "Start raising by October 2027.", "what the sender reads");
    assert.equal(raise(opened, new Date(2027, 5, 2)).headline, "Start raising by October 2027.", "what the link says in June");
    const typed = company(3_500_000, entered);
    assert.equal(buildCopiedRunwayPlanQuery(typed, "seed", profileCashAsOf(typed, copied)), buildSharedRunwayPlanQuery(typed, "seed"));
    assert.equal(buildCopiedRunwayPlanQuery(EMPTY_OPERATOR_PROFILE, null, copied), "", "no cash, no day");
  });

  it("knows a plan by its figures, not by the day of its cash", () => {
    const mine = { profile: company(3_500_000, entered), stage: null };
    assert.ok(isSamePlan(mine, { profile: { ...mine.profile, cashAsOf: undefined }, stage: null }));
    assert.ok(!isSamePlan(mine, { profile: { ...mine.profile, cashUsd: 1 }, stage: null }));
  });

  it("moves with either half, and keeps a line saved before there were two", () => {
    assert.deepEqual(resolveRaiseLine({}), { closeMonths: 6, cushionMonths: 6, atMonths: 12 });
    assert.deepEqual(resolveRaiseLine({ raiseAtRunwayMonths: 9 }), { closeMonths: 6, cushionMonths: 3, atMonths: 9 });
    assert.deepEqual(resolveRaiseLine({ raiseAtRunwayMonths: 4 }), { closeMonths: 4, cushionMonths: 0, atMonths: 4 });
    const slower = raise(company(3_500_000, entered, { raiseCloseMonths: 9, raiseAtRunwayMonths: 15 }), entered);
    assert.equal(slower.headline, "Start raising by July 2027.");
    assert.match(slower.leaves, /9 months to close and 6 months of cash/);
  });

  it("fits a week with fundraising on hold to the date, without guessing when it ends", () => {
    assert.equal(
      raise(company(3_500_000, entered), entered, true).hold,
      "If fundraising restarts before October 2027, go then. If it hasn't, start in October anyway.",
    );
    assert.equal(raise(company(1_600_000, entered), entered, true).hold, "Your cash sets the date, so don't wait for fundraising to restart.");
  });

  it("gives a company already under its months a plain answer", () => {
    const ten = raise(company(1_600_000, entered), entered);
    assert.equal(ten.headline, "Start raising now.");
    assert.equal(ten.leaves, "You have 10 months of cash. If the round takes 6 months to close, you'd have about 4 months left, less than the 6 you want.");
    assert.match(raise(company(640_000, entered), entered).leaves, /^You have 4 months of cash, and we've allowed 6 months to close\. Cut spending too/);
    assert.equal(raise(company(1_920_000, entered), entered).leaves, "That leaves 6 months to close and 6 months of cash when the money arrives.");
    assert.match(raise(company(320_000, entered), new Date(2027, 4, 1)).leaves, /^On these figures your cash ran out around February 2027\./);
  });
});

describe("the day of the cash figure", () => {
  it("is the day cash or runway was typed, and no other edit moves it", () => {
    const typed = company(3_500_000, entered);
    assert.equal(typed.cashAsOf, "2026-12-23");
    assert.equal(setOperatorProfileField(typed, "monthlyBurnUsd", 1, new Date(2027, 1, 1)).cashAsOf, "2026-12-23");
    assert.equal(setOperatorProfileField(typed, "runwayMonths", 9, new Date(2027, 1, 1)).cashAsOf, "2027-02-01");
    assert.equal(setOperatorProfileField(typed, "cashUsd", undefined).cashAsOf, undefined);
  });

  it("falls back to the last edit, and is never later than today", () => {
    const now = new Date(2027, 0, 20, 9);
    assert.equal(profileCashAsOf({ version: 1, cashUsd: 1, updatedAt: new Date(2026, 11, 1, 12).toISOString() }, now).toDateString(), "Tue Dec 01 2026");
    assert.equal(profileCashAsOf({ version: 1, cashUsd: 1 }, now), now);
    assert.equal(profileCashAsOf({ version: 1, cashUsd: 1, cashAsOf: "2030-01-01" }, now), now);
  });
});

describe("months between two days", () => {
  it("undoes dateAfterMonths", () => {
    for (const from of [new Date(2026, 0, 31, 8), new Date(2026, 11, 23, 12)]) {
      for (const span of [0, 0.4, 1, 2.75, 13.5]) {
        assert.ok(Math.abs(monthsElapsed(from, dateAfterMonths(from, span)) - span) < 1e-6, `${span} from ${from.toDateString()}`);
      }
    }
    assert.equal(monthsElapsed(new Date(2027, 0, 1), new Date(2026, 0, 1)), 0);
  });
});

describe("hiring before the raise", () => {
  const hires = (people: number, yearlyCostUsd: number) =>
    describeHiresAgainstRaise({
      people, yearlyCostUsd, costLabel: "$180k", cashUsd: 3_500_000, netBurnUsd: 160_000, line: resolveRaiseLine({}), asOf: entered, now: entered,
    });

  it("says how much sooner the month comes", () => {
    assert.equal(hires(2, 180_000), "Hiring 2 people at $180k each a year would bring the date forward to July 2027.");
    assert.equal(hires(20, 180_000), "Hiring 20 people at $180k each a year would mean raising now.");
    assert.equal(hires(1, 1_000), "Hiring 1 person at $180k a year wouldn't change the month.");
  });
});

describe("how long fundraising holds have lasted", () => {
  const rule = buildCanonicalBoundedDecisionRules({
    regime: "SCARCITY",
    thresholds: { tightnessRegime: 70, riskAppetiteRegime: 50 },
    scores: { tightness: 90, riskAppetite: 47 },
  }).find((entry) => entry.area === "capital-raising");
  assert.ok(rule);
  const series = (points: readonly [number, number][]) =>
    points.map(([tightness, riskAppetite], index) => ({
      year: 2000, month: index + 1, recordDate: `2000-${String(index + 1).padStart(2, "0")}-28`, regime: "SCARCITY" as const, summary: "", tightness, riskAppetite,
    }));

  it("runs a hold from a pause line to both restart lines, and leaves out the one still on", () => {
    // Pauses at 90, eases to 70 without restarting, restarts at 60/60, then pauses again and stays.
    assert.deepEqual(pastHoldMonths(series([[50, 60], [90, 60], [70, 60], [60, 50], [60, 60], [50, 40], [50, 60], [50, 40]]), rule), [1, 3]);
  });

  it("states the record's own counts and no end for this one", () => {
    const lengths = pastHoldMonths(getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER), rule);
    assert.ok(lengths.length >= 6, JSON.stringify(lengths));
    assert.equal(describePastHolds([1, 22, 23]), "Since 1990, fundraising holds have lasted 1, 22 and 23 months. We can't tell you when this one will end.");
    assert.equal(describePastHolds([4]), null);
  });
});
