import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { checkWeeklyClaims } from "../../../lib/delivery/weeklyClaimsCheck";
import { ENGINE_VERSION } from "../../../lib/regimeEngine";
import { getPublishedBriefs } from "../../../lib/report/brief/publishedBriefs";

/*
 * The live check on hand-written surfaces. That it agrees with real ones, on an ordinary and a
 * held week, is a case in tests/repoRules/weeklyClaimParity.test.tsx.
 */

const GUIDANCE = "Conditions are tightening. Only say yes to what a customer is already counting on.";
const CHANGES_IF = "Funding pressure falls below 70.";

const agent = {
  recordDate: "2026-12-18",
  conditions: { label: "Freezing" },
  confidence: { label: "MED" },
  scores: { tightness: { value: 90 }, riskAppetite: { value: 47 } },
  change: { comparedWith: { recordDate: "2026-12-10" } },
  guidance: { call: GUIDANCE },
};

const week = (): Record<string, string> => ({
  "/api/agent?view=state": JSON.stringify(agent),
  "/api/cli/status": JSON.stringify({ regime: "Freezing", confidence: { label: "MED" }, call: { summary: GUIDANCE } }),
  "/api/decision": JSON.stringify({ action: GUIDANCE, stance: "Freezing", confidence: "MED", reversalTrigger: CHANGES_IF }),
  "/api/scores": JSON.stringify({ tightness: 90, riskAppetite: 47, confidence: "MED", recordDate: "Dec 18, 2026" }),
  "/brief.md": `# Whether Weekly Brief — 2026-12-18\n\n> **Conditions:** Freezing (money is expensive)  \n\n## This Week's Guidance\n\n${GUIDANCE}\n\n**Conditions change if:** ${CHANGES_IF}\n`,
  "/": `<main><h1 class="x">Only say yes to what a customer is <em>already</em> counting on.</h1></main>`,
});

const serving = (first: Record<string, string>, second = first) => {
  let reads = 0;
  const waits: number[] = [];
  const serve = async (path: string) => {
    if (path === "/api/agent?view=state") reads += 1;
    const body = (reads > 1 ? second : first)[path];
    return body === undefined ? new Response("not found", { status: 404 }) : new Response(body);
  };
  return { serve, waits, options: { briefs: [], wait: async (ms: number) => void waits.push(ms) } };
};

describe("checkWeeklyClaims", () => {
  it("passes a week every surface tells the same way, on one read", async () => {
    const { serve, waits, options } = serving(week());
    assert.deepEqual(await checkWeeklyClaims(serve, options), { ok: true });
    assert.deepEqual(waits, []);
  });

  it("names the claim, both surfaces and both values", async () => {
    const { serve, options } = serving({ ...week(), "/": "<h1>Freeze new commitments.</h1>" });
    assert.equal(
      (await checkWeeklyClaims(serve, options)).error,
      `the guidance: /api/agent says "${GUIDANCE}", the homepage says "Freeze new commitments."`,
    );
    const scores = serving({ ...week(), "/api/scores": JSON.stringify({ tightness: 91, riskAppetite: 47, confidence: "MED", recordDate: "Dec 17, 2026" }) });
    assert.match((await checkWeeklyClaims(scores.serve, scores.options)).error ?? "", /the two scores: .*"90 and 47".*"91 and 47"; the data's date: .*Dec 18, 2026.*Dec 17, 2026/);
  });

  it("reads again before it reports, because a cached page is rebuilt after it is asked for", async () => {
    const { serve, waits, options } = serving({ ...week(), "/": "<h1>Last week's answer.</h1>" }, week());
    assert.deepEqual(await checkWeeklyClaims(serve, options), { ok: true });
    assert.equal(waits.length, 1);
  });

  it("reports a surface that is gone, or that no longer prints a claim", async () => {
    const { "/brief.md": _brief, ...withoutBrief } = week();
    const gone = serving(withoutBrief);
    assert.equal((await checkWeeklyClaims(gone.serve, gone.options)).error, "/brief.md answered 404");
    const silent = serving({ ...week(), "/": "<h2>No headline</h2>" });
    assert.equal((await checkWeeklyClaims(silent.serve, silent.options)).error, "the homepage no longer prints a headline");
    const reshaped = serving({ ...week(), "/api/scores": "{}" });
    assert.match((await checkWeeklyClaims(reshaped.serve, reshaped.options)).error ?? "", /^\/api\/scores no longer has the fields/);
  });

  it("holds the week to last week's brief when this engine scored one", async () => {
    const brief = getPublishedBriefs().find((entry) => entry.scores?.engineVersion);
    assert.ok(brief);
    const lastWeek = { ...brief, recordDate: "2026-12-10", scores: { ...brief.scores, tightness: 90, riskAppetite: 45, tightnessDelta: null, riskAppetiteDelta: null, engineVersion: ENGINE_VERSION } };
    const { serve, options } = serving(week());
    assert.deepEqual(await checkWeeklyClaims(serve, { ...options, briefs: [lastWeek] }), { ok: true });

    const monthEnd = { ...agent, change: { comparedWith: { recordDate: "2026-11-30" } } };
    const stale = serving({ ...week(), "/api/agent?view=state": JSON.stringify(monthEnd) });
    assert.equal(
      (await checkWeeklyClaims(stale.serve, { ...stale.options, briefs: [lastWeek] })).error,
      "the week is compared with Nov 30, 2026, not last week's brief of Dec 10, 2026",
    );
  });
});
