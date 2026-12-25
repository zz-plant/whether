import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFile } from "node:fs/promises";
import {
  buildSharedRunwayPlanQuery,
  EMPTIED_PLAN_FRAGMENT,
  followOpenedPlan,
  planFragment,
  readPlanFragment,
  readSharedRunwayPlan,
  resolveSharedRunwayProfile,
  splitPlanFromQuery,
} from "../../../app/operate/components/runwayPlanLink";
import { EMPTY_OPERATOR_PROFILE, OPERATOR_PROFILE_LIMITS, resolveProfileRunway } from "../../../lib/operatorProfile";

/**
 * A runway plan you can send someone.
 *
 * The scenario studio beside it has had `?rate=` and `?slope=` since it was
 * written and `/history/compare` takes its two months from the URL; the planner
 * kept its figures in local storage, so the one output on that page built to be
 * taken to a board meeting existed only in the browser that typed it.
 *
 * The thing worth guarding is not the round trip but the refusals: a URL is
 * written by whoever sends it, and this is the one path by which a figure could
 * reach a board memo without passing the validator the input box enforces.
 */

const profile = { ...EMPTY_OPERATOR_PROFILE, runwayMonths: 14, monthlyBurnUsd: 220000, sector: "b2b-saas" as const };

describe("shared runway plan link", () => {
  it("round-trips a plan", () => {
    const query = buildSharedRunwayPlanQuery(profile, "seed");
    const read = readSharedRunwayPlan(new URLSearchParams(query));

    assert.equal(read.profile.runwayMonths, 14);
    assert.equal(read.profile.monthlyBurnUsd, 220000);
    assert.equal(read.profile.sector, "b2b-saas");
    assert.equal(read.stage, "seed");
  });

  /*
   * `lib/operatorProfile` drops a figure outside its limits rather than
   * clamping it, because beyond them a value is a typo or a units mix-up. A
   * link must not be the way around that.
   */
  it("refuses a figure the input box would refuse", () => {
    const beyond = OPERATOR_PROFILE_LIMITS.runwayMonths.max + 1;
    const read = readSharedRunwayPlan(new URLSearchParams(`runway=${beyond}&burn=-5`));

    assert.equal(read.profile.runwayMonths, undefined, "a runway past the limit is a units mix-up, not a long runway");
    assert.equal(read.profile.monthlyBurnUsd, undefined);
  });

  it("refuses a sector or stage the dropdown does not offer", () => {
    const read = readSharedRunwayPlan(new URLSearchParams("sector=crypto&stage=unicorn"));
    assert.equal(read.profile.sector, undefined);
    assert.equal(read.stage, null);
  });

  it("ignores junk rather than treating it as zero", () => {
    const read = readSharedRunwayPlan(new URLSearchParams("runway=&burn=lots&growth=NaN"));
    assert.deepEqual(read.profile, {});
    assert.equal(read.stage, null);
  });

  it("reads the whole value or none of it, and money's own shorthand", () => {
    // parseFloat read `cash=2.1M` as $2.10 and `runway=14months` as 14.
    const read = readSharedRunwayPlan(new URLSearchParams("cash=2.1M&burn=150k&revenue=0&runway=14months&growth=12abc&margin=7O"));
    assert.deepEqual(read.profile, { cashUsd: 2_100_000, monthlyBurnUsd: 150_000, monthlyRevenueUsd: 0 });
    // A suffix means nothing on a figure that is not money.
    assert.equal(readSharedRunwayPlan(new URLSearchParams("runway=2k")).profile.runwayMonths, undefined);
  });

  it("round-trips every figure the planner writes, decimals and negatives included", () => {
    const full = {
      ...EMPTY_OPERATOR_PROFILE,
      cashUsd: 2_100_000.5,
      monthlyBurnUsd: 220_000,
      monthlyRevenueUsd: 0,
      monthlyGrowthPct: -2.5,
      grossMarginPct: 71.25,
    };
    const read = readSharedRunwayPlan(new URLSearchParams(buildSharedRunwayPlanQuery(full, null)));
    assert.deepEqual(read.profile, {
      cashUsd: 2_100_000.5,
      monthlyBurnUsd: 220_000,
      monthlyRevenueUsd: 0,
      monthlyGrowthPct: -2.5,
      grossMarginPct: 71.25,
    });
  });

  /* A half-filled planner produces a short link rather than one asserting zeros
     nobody typed — the same reason the panel refuses to size a plan until the
     three required figures are there. */
  it("omits what was never entered", () => {
    const query = buildSharedRunwayPlanQuery({ ...EMPTY_OPERATOR_PROFILE, runwayMonths: 9 }, null);
    assert.equal(query, "runway=9");
    assert.equal(buildSharedRunwayPlanQuery(EMPTY_OPERATOR_PROFILE, null), "");
  });

  /* The default stage is what a reader who has chosen nothing already has, so
     carrying it would put a parameter in every link to say nothing. */
  it("leaves the default stage out of the link", () => {
    assert.equal(buildSharedRunwayPlanQuery(EMPTY_OPERATOR_PROFILE, "series-a"), "");
    assert.equal(buildSharedRunwayPlanQuery(EMPTY_OPERATOR_PROFILE, "series-b"), "stage=series-b");
  });

  /*
   * Following a link shows the sender's plan and leaves the recipient's saved
   * figures alone, in both directions: they are not written, and not read into it.
   */
  it("names a filing only for the figures it filled", () => {
    const filing = { ticker: "BYND", name: "Fixture Foods", periodEnd: "2026-06-30", debtUsd: 500, longTermInvestmentsUsd: 0 };
    const stored = { ...EMPTY_OPERATOR_PROFILE, cashUsd: 100, monthlyBurnUsd: 20, monthlyRevenueUsd: 10, filing };
    // The reader's own link says what the filing said; a sector says nothing about it.
    assert.deepEqual(resolveSharedRunwayProfile(stored, { cashUsd: 100, monthlyBurnUsd: 20, monthlyRevenueUsd: 10 }).filing, filing);
    assert.deepEqual(resolveSharedRunwayProfile(stored, { sector: "consumer" }).filing, filing);
    // Someone else's figures are not that company's, and carry none of its debt.
    for (const shared of [{ cashUsd: 900 }, { runwayMonths: 9 }, { monthlyBurnUsd: 5 }, { monthlyGrowthPct: 3 }]) {
      assert.equal(resolveSharedRunwayProfile(stored, shared).filing, undefined);
    }
    assert.equal(resolveProfileRunway(resolveSharedRunwayProfile(stored, { cashUsd: 90 }))?.debtLimitsRunway, undefined);
  });

  it("shows a link's plan alone, so the sender's company is never sized on the reader's figures", () => {
    const stored = {
      ...EMPTY_OPERATOR_PROFILE, cashUsd: 900_000, monthlyBurnUsd: 10_000, monthlyGrowthPct: 8, raiseAtRunwayMonths: 12, sector: "consumer" as const,
    };
    const opened = resolveSharedRunwayProfile(stored, { runwayMonths: 6 });
    assert.equal(opened.runwayMonths, 6);
    for (const key of ["cashUsd", "monthlyBurnUsd", "monthlyGrowthPct", "raiseAtRunwayMonths", "sector"] as const) {
      assert.equal(opened[key], undefined, `${key} is the reader's, and the sender left it out`);
    }
    assert.equal(stored.cashUsd, 900_000, "and the stored profile is not written by being read");
  });

  it("lays a link with only a sector over the reader's own figures", () => {
    const stored = { ...EMPTY_OPERATOR_PROFILE, cashUsd: 900_000 };
    const merged = resolveSharedRunwayProfile(stored, { sector: "consumer" });
    assert.equal(merged.cashUsd, 900_000);
    assert.equal(merged.sector, "consumer");
  });

  it("carries the company's own runway lines, so the people it is sent to see the lines agreed", () => {
    const query = buildSharedRunwayPlanQuery({ ...EMPTY_OPERATOR_PROFILE, raiseAtRunwayMonths: 12, hiringPauseAtRunwayMonths: 9 }, null);
    assert.equal(query, "raiseAt=12&hirePauseAt=9");
    const read = readSharedRunwayPlan(new URLSearchParams(query)).profile;
    assert.equal(read.raiseAtRunwayMonths, 12);
    assert.equal(read.hiringPauseAtRunwayMonths, 9);
    assert.equal(readSharedRunwayPlan(new URLSearchParams("raiseAt=0")).profile.raiseAtRunwayMonths, undefined);
  });

  it("carries cash as a short param and round-trips it", () => {
    const query = buildSharedRunwayPlanQuery({ ...EMPTY_OPERATOR_PROFILE, cashUsd: 2_100_000 }, null);
    assert.equal(query, "cash=2100000");
    assert.equal(readSharedRunwayPlan(new URLSearchParams(query)).profile.cashUsd, 2_100_000);
  });

  /*
   * The planner's projects travel with the plan, one `project` per row. A
   * figure outside its limits is dropped like any other, and the row stays.
   */
  it("carries the engineer-week cost and each project row, blank rows included", () => {
    const query = buildSharedRunwayPlanQuery(
      {
        ...EMPTY_OPERATOR_PROFILE,
        engineerWeekCostUsd: 4500,
        paybackProjects: [{ name: "Importer_v2", weeksToShip: 6, engineers: 2, hoursSavedPerMonth: 160, hourlyCostUsd: 80 }, {}],
      },
      null,
    );
    const read = readSharedRunwayPlan(new URLSearchParams(query));
    assert.equal(read.profile.engineerWeekCostUsd, 4500);
    assert.deepEqual(read.profile.paybackProjects, [
      { name: "Importer_v2", weeksToShip: 6, engineers: 2, hoursSavedPerMonth: 160, hourlyCostUsd: 80 },
      {},
    ]);
    assert.match(query, /project=6_2_160_80__Importer_v2&project=_____/, "the link reads as typed, with no escaped separators");
    assert.equal(readSharedRunwayPlan(new URLSearchParams("engWeek=4.5k")).profile.engineerWeekCostUsd, 4500);
  });

  it("drops a project's out-of-range or malformed figure and keeps the rest of the row", () => {
    const read = readSharedRunwayPlan(new URLSearchParams("project=6_500_12abc_80__Importer"));
    assert.deepEqual(read.profile.paybackProjects, [{ name: "Importer", weeksToShip: 6, hourlyCostUsd: 80 }]);
    const many = new URLSearchParams(Array.from({ length: 6 }, (_, index) => ["project", `${index + 1}_1____`]));
    assert.equal(readSharedRunwayPlan(many).profile.paybackProjects?.length, 4);
  });

  /*
   * Until 2026-12-22 every edit went into the query, so each figure typed was a request to the
   * server while /privacy said the profile is never sent. A fragment is the part a browser keeps.
   */
  it("puts the plan in the fragment, which is never sent, and reads it back", () => {
    const query = buildSharedRunwayPlanQuery({ ...profile, monthlyRevenueUsd: 40_000 }, "seed");
    const link = new URL(`https://whether.work/operate/financial${planFragment(query)}`);
    assert.equal(link.search, "");
    assert.equal(`${link.origin}${link.pathname}`, "https://whether.work/operate/financial");
    assert.deepEqual(readSharedRunwayPlan(readPlanFragment(link.hash)), readSharedRunwayPlan(new URLSearchParams(query)));
    assert.equal(planFragment(""), "", "a plan with nothing in it adds nothing to the address");
  });

  it("reads no plan in an anchor", () => {
    for (const hash of ["", "#", "#saas-multiples", "#ops-runway-lines", "#cash=5"]) assert.equal(readPlanFragment(hash), null, hash);
  });

  it("takes an older link's plan out of the query and leaves the rest, the server's runway band included", () => {
    const { plan, rest } = splitPlanFromQuery("cash=2100000&burn=180000&month=3&project=6_2_160_80__A&project=_____&stage=seed&sector=consumer");
    assert.equal(rest, "month=3");
    const read = readSharedRunwayPlan(new URLSearchParams(plan));
    assert.equal(read.profile.cashUsd, 2_100_000);
    assert.equal(read.profile.paybackProjects?.length, 2);
    assert.equal(read.stage, "seed");
    assert.deepEqual(splitPlanFromQuery("runway=tight&month=3"), { plan: "", rest: "runway=tight&month=3" });
    assert.deepEqual(splitPlanFromQuery("runway=14"), { plan: "runway=14", rest: "" });
  });

  it("keeps an opened plan through a section link, and lets it go when it is cleared", () => {
    const plan = "cash=2100000&burn=180000";
    const fromHash = followOpenedPlan(followOpenedPlan(null, { hash: "", query: "" }), { hash: `plan&${plan}`, query: "" });
    assert.equal(fromHash.plan, plan);
    const atSection = followOpenedPlan(fromHash, { hash: "saas-multiples", query: "" });
    assert.equal(atSection.plan, plan, "the sender's figures, not the reader's own");
    assert.equal(followOpenedPlan(atSection, { hash: "plan&cash=5", query: "" }).plan, "cash=5", "another link replaces it");

    // An older link: read from the query, moved to the fragment, then cleared with the query still reported.
    const fromQuery = followOpenedPlan(null, { hash: "", query: plan });
    assert.equal(fromQuery.plan, plan);
    const moved = followOpenedPlan(fromQuery, { hash: `plan&${plan}`, query: plan });
    assert.equal(moved.plan, plan);
    assert.equal(followOpenedPlan(moved, { hash: "", query: plan }).plan, "", "cleared");
    assert.equal(followOpenedPlan(fromQuery, { hash: "", query: "" }).plan, plan, "the query going first loses nothing");
  });

  it("keeps what was edited in an opened plan, even emptied, until another plan or none is there", () => {
    const edited = { profile: EMPTY_OPERATOR_PROFILE, stage: null };
    const emptied = { hash: "plan&cash=5", query: "", plan: "", edited };
    const inPlace = followOpenedPlan(emptied, { hash: EMPTIED_PLAN_FRAGMENT.slice(1), query: "" });
    assert.equal(inPlace.edited, edited, "its own fragment");
    assert.equal(followOpenedPlan(inPlace, { hash: "saas-multiples", query: "" }).edited, edited, "a section link");
    assert.equal(followOpenedPlan(inPlace, { hash: "plan&cash=9", query: "" }).edited, undefined, "another link");
    assert.equal(followOpenedPlan(inPlace, { hash: "", query: "" }).edited, undefined, "closed");
  });

  it("asks the server for nothing when a figure is typed", async () => {
    const panel = await readFile("app/operate/components/runwayPlannerPanel.tsx", "utf8");
    assert.doesNotMatch(panel, /useRouter|router\.|fetch\(/, "a navigation would send the figures");
    assert.match(panel, /if \(fromLink\) \{[\s\S]{0,260}return;\s+\}\s+saveAsOwn\(\);/, "a link's plan is edited in its link, and only your own figures are saved");
  });
});
