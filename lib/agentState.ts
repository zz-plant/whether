import { z } from "zod";
import { formatMarginStamp } from "./report/wording/reportFormatting";
import { buildAgentEndpoints } from "./agent/discovery";
import { REGIME_KEYS } from "./agent/inputs";
import { loadAgentInterfaceContext, type AgentInterfaceContext } from "./agentInterface";
import { REGIME_WEATHER_RATIONALES } from "./regimePresentation";
import { decisionAreaLabel, ruleMetricLabel, type DecisionArea, type RuleCondition } from "./report/decisions/boundedDecisionRules";
import { describeHoldLimit } from "./report/company/raiseDate";
import { operatingLeverToDecisionArea } from "./report/decisions/businessAreaMap";
import { assessPublishReadiness } from "./report/brief/briefPublishGuard";
import { comparisonBasis } from "./report/changes/comparisonBasis";
import { areaStateAt, buildDecisionMovementForReport } from "./report/changes/decisionMovement";
import { findSignalDelta } from "./report/signals/evidenceReaderModel";
import { buildSharedCorridorRails } from "./report/decisions/operatingCalls";
import { describeScoreMovementCaveat, listScoreMovementParts } from "./report/changes/scoreMovement";
import { toScoringBasisPayload } from "./report/scores/scoringBasis";
import { summarizeSourcesBehind } from "./report/data/sourceHealth";
import { signalReadingMeaning } from "./report/wording/signalTranslations";
import { buildUseConstraint } from "./report/wording/useConstraint";
import { siteUrl } from "./siteUrl";
import { isSavedCopy } from "./report/data/provenanceStatus";
import { resolveWeekGuidance } from "./report/brief/weeklyBriefSnapshot";

/**
 * The compact state an agent decides from.
 *
 * The full brief answers "everything Whether says this week" in about 22KB, and
 * over MCP twice that, of which the part an agent acts on is under 2KB: which
 * conditions, how sure, whether the data is live and current, where each score sits
 * against its lines, what moved and why, and the guidance. Those facts were spread
 * across `/api/scores` (no lines, no guidance), `/api/cli/status` (no scores) and
 * `/api/agent` (buried), each with its own field names. This is one answer, built
 * from the same context as the full brief, with its shape published as a schema so
 * an agent can read the contract without making a call.
 *
 * Machine fields keep the names the rest of the API uses (`tightness`,
 * `riskAppetite`); each carries the name a reader sees beside it (`label`).
 */

/** The Monday 14:00 UTC publication that follows `now` (strictly after it). */
export const nextWeeklyCallDue = (now: Date): string => {
  const due = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 14));
  due.setUTCDate(due.getUTCDate() + ((8 - due.getUTCDay()) % 7));
  if (due.getTime() <= now.getTime()) due.setUTCDate(due.getUTCDate() + 7);
  return due.toISOString();
};

const sideSchema = z.enum(["above", "below", "at"]);

const lineSchema = z.object({
  line: z.number().describe("The score where this line is set."),
  distance: z.number().describe("Points between today's score and the line. Never negative."),
  side: sideSchema.describe("Which side of the line today's score is on."),
});

const conditionLineSchema = lineSchema.extend({
  met: z.boolean().describe("True when the line's condition is met today. For the pause line, that means the pause applies."),
});

const scoreSchema = z.object({
  label: z.string().describe("The name a reader sees for this score."),
  value: z.number().describe("Today's score, 0 to 100."),
  meaning: z.string().describe("What today's level means, in words."),
  pause: conditionLineSchema.nullable().describe("The line past which new commitments pause. Null when none is stated this week."),
  resume: conditionLineSchema.nullable().describe("The line past which paused work resumes. Null when none is stated this week."),
  change: lineSchema.describe("The line at which the conditions themselves change."),
  previous: z.number().nullable().describe("The score at the earlier reading in `change.comparedWith`. Null when nothing was compared."),
  delta: z.number().nullable().describe("Today's score minus `previous`, over the whole span, not per week."),
  perWeek: z.number().nullable().describe("`delta` spread over the days between the two readings, in points per week: what to pass a velocity."),
  moved: z
    .array(z.object({ source: z.string(), label: z.string(), points: z.number() }))
    .describe("What `delta` is made of, signed. The points add up to `delta`. Empty when nothing moved or the split is not available."),
});

/** Which inputs set the scores (`lib/report/scores/scoringBasis.ts`), shared by the state and the full brief. */
const scoringBasisSchema = z
  .object({
    key: z
      .enum(["record", "extended"])
      .describe("record: the scores use only the inputs the archive has for every month-end, so the record and the calibration study test the same score that sets the guidance. extended: a reading scored before 2026-10-09, when the scores also counted inputs the record can't test."),
    label: z.string().describe("The basis in the words a reader sees beside the guidance."),
    warning: z
      .string()
      .nullable()
      .describe("What the inputs left out would do, when they would put a score past a change, pause or restart line the published score is not past. Null otherwise."),
    notCounted: z
      .array(
        z.object({
          score: z.enum(["tightness", "riskAppetite"]),
          inputs: z.string().describe("What the inputs left out are called."),
          value: z.number().describe("The score with them counted."),
          published: z.number().describe("The published score, which leaves them out."),
          line: z.string().nullable().describe("The line they would push the score past. Null when none."),
        }),
      )
      .describe("Each score that the inputs outside the record would move. Nothing published uses them."),
  })
  .describe("Which inputs set the scores. Additive: every other field is unchanged.");

const areaStandingSchema = z.object({
  area: z.enum(["hiring", "product-tempo", "capital-raising", "burn-discipline", "expansion-bets"]),
  label: z.string().describe("The area name a reader sees."),
  state: z
    .enum(["pause", "hold", "resume"])
    .describe("pause: a pause line is met. resume: all restart lines are met. hold: between the two."),
  action: z.string().describe("This week's guidance for this area."),
  nextLine: z
    .object({
      kind: z.enum(["pause", "resume"]).describe("Which line would change this area's state next."),
      score: z.enum(["tightness", "riskAppetite"]),
      line: z.number(),
      distance: z.number().describe("Points from today's score to this line; 0 when at or past it."),
    })
    .nullable()
    .describe("The closest line that would change this area's state (the blocking restart line when paused, otherwise the nearest pause line)."),
  holdLimit: z
    .string()
    .nullable()
    .describe("What a pause on this area leaves to the company's own cash. Fundraising has one: a company down to its raise date should start even while the area is paused. Say it with the pause. Null for every other area, and while the area isn't paused."),
});

export const agentStateSchema = z.object({
  version: z.literal("v1"),
  generatedAt: z.string(),
  recordDate: z.string().describe("The date of the reading, ISO."),
  headline: z.string().describe("The state in one sentence, for an agent that only quotes."),
  freshness: z.object({
    fetchedAt: z.string(),
    recordAgeDays: z.number(),
    live: z.boolean().describe("True when the reading came from a live fetch."),
    fallback: z.boolean().describe("True when it is a saved copy, not a live reading."),
    nextCallDue: z
      .string()
      .describe("ISO time of the next weekly publication (Mondays 14:00 UTC, the cron in cloudflare.config.ts). The guidance is current until then. After it, re-read before quoting."),
  }),
  automation: z
    .object({
      ready: z.boolean(),
      refusal: z.string().nullable().describe("Why not, when `ready` is false: a fallback reading, or one too old to name this week."),
    })
    .describe("True when the reading is live and current, so a system may act on the data without a person first confirming it is not a saved copy or stale. It is about the data, not what the guidance says. Check it before automating."),
  conditions: z.object({
    key: z.enum(REGIME_KEYS).describe("The stable engine key."),
    label: z.string().describe("The word to say to a person."),
    meaning: z.string(),
  }),
  confidence: z.object({
    label: z.enum(["HIGH", "MED", "LOW"]),
    percent: z
      .number()
      .describe(
        "The margin as a number: 55 plus the points of distance from the line where conditions can change, floored at 35 and capped at 92. It is the raw distance, not a probability, and it does not step down when `label` does for a stale fallback. Only the label accounts for staleness.",
      ),
    meaning: z.string(),
  }),
  scores: z.object({ tightness: scoreSchema, riskAppetite: scoreSchema }),
  change: z.object({
    direction: z.enum(["improving", "deteriorating", "mixed", "stable", "unavailable"]),
    regimeChanged: z.boolean(),
    comparedWith: z
      .object({ recordDate: z.string(), label: z.string() })
      .nullable()
      .describe("The earlier reading every `previous` and `delta` is measured against: last week's published brief, or the previous month-end snapshot where there is none from the previous one to two weeks. `days` says which."),
    days: z.number().nullable().describe("Days between that reading and this one."),
    note: z.string().nullable().describe("A caveat on `moved` where a part is an input the earlier score never had."),
    summary: z
      .string()
      .nullable()
      .describe("What the change did to the decisions, in one sentence: which areas' pause or restart lines were crossed since `comparedWith`, or that none were. Null when nothing was compared."),
    crossed: z
      .array(
        z.object({
          moved: z
            .enum(["paused", "lifted", "resumable", "resumeLost"])
            .describe("paused: the pause now applies. lifted: it no longer does, and the restart line is not met yet. resumable: the restart lines are now met. resumeLost: they no longer are."),
          areas: z
            .array(z.enum(["hiring", "product-tempo", "capital-raising", "burn-discipline", "expansion-bets"]))
            .describe("The areas that moved this way, in the brief's row order."),
          because: z
            .array(
              z.object({
                score: z.enum(["tightness", "riskAppetite"]),
                line: z.number().describe("The score where the line is set."),
                direction: z.enum(["rose", "fell"]).describe("Which way the score went through it."),
              }),
            )
            .describe("The lines that decided it, for any of those areas."),
        }),
      )
      .describe("How the areas' pause or resume state changed since `comparedWith`, grouped by the way it moved. Empty when none changed, or when nothing was compared. An area not listed is where it was."),
  }),
  guidance: z.object({
    call: z.string(),
    doNow: z.array(z.string()),
    avoidNow: z.array(z.string()),
    flipConditions: z.array(z.string()).describe("What would change the guidance."),
  }),
  areas: z
    .array(areaStandingSchema)
    .describe("Each operating area's standing against its own numeric lines today, in the brief's row order."),
  scoringBasis: scoringBasisSchema,
  use: z.object({ summary: z.string(), humanReview: z.string(), policy: z.string() }),
  links: z.object({ brief: z.string(), full: z.string(), trust: z.string() }),
});

type AgentState = z.infer<typeof agentStateSchema>;

/* The field keeps its name; pages call the same number the margin (2026-10-09). */
const CONFIDENCE_MEANING =
  "The margin: how far the scores are from changing conditions. It is not a probability. Pages label it \"Room before a change\".";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const startOfUtcDay = (value: Date) => Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());

const daysBetween = (earlierIso: string, laterIso: string): number | null => {
  const earlier = new Date(earlierIso);
  const later = new Date(laterIso);
  if (Number.isNaN(earlier.valueOf()) || Number.isNaN(later.valueOf())) return null;
  return Math.round((startOfUtcDay(later) - startOfUtcDay(earlier)) / MS_PER_DAY);
};

const roundToTenth = (value: number) => Math.round(value * 10) / 10;

const positionAgainst = (value: number, line: number) => ({
  line,
  distance: roundToTenth(Math.abs(value - line)),
  side: value === line ? ("at" as const) : value > line ? ("above" as const) : ("below" as const),
});

const lowerFirst = (value: string) => `${value.charAt(0).toLowerCase()}${value.slice(1)}`;

const scoreHeadline = (score: AgentState["scores"]["tightness"]) => {
  const pause = score.pause;
  if (!pause) return `${score.label} ${score.value}`;
  const position = `${score.label} ${score.value} is ${pause.distance} ${pause.side} its pause line of ${pause.line}`;
  return pause.met ? `${position}, so the pause applies` : position;
};

/**
 * The guidance, from the week's report and its posture state. `/api/cli/status` prints the same
 * four facts as its `call`, under the names it had first (`lib/cli/contracts.ts`), so the CLI and
 * an agent cannot be told different guidance for one reading.
 *
 * On a held week what would change the guidance is the hold's condition, the
 * brief's "Conditions change if" (`whatFlipsNext.flipTrigger`). This listed the two
 * score lines there too, "Funding pressure above 70" and "Risk appetite at or below
 * 50", beside a call that said to keep your current plan until the scores agree.
 *
 * `call` is the guidance every paste and Monday send prints (`resolveWeekGuidance`).
 */
export const buildAgentGuidance = ({
  reportData,
  postureState,
}: {
  reportData: AgentInterfaceContext["reportData"];
  postureState: AgentInterfaceContext["postureState"];
}): AgentState["guidance"] => ({
  call: resolveWeekGuidance(reportData, postureState),
  doNow: reportData.startItems,
  avoidNow: reportData.stopItems,
  flipConditions: reportData.assessment.policyAssessment.refusal.refused
    ? [postureState.whatFlipsNext.flipTrigger]
    : [...postureState.whatFlipsNext.thresholds],
});

const distanceToCondition = (
  condition: RuleCondition,
  scores: { tightness: number; riskAppetite: number },
) => {
  const current = scores[condition.metric];
  const gap =
    condition.operator === ">" || condition.operator === ">="
      ? condition.value - current
      : current - condition.value;
  return roundToTenth(Math.max(0, gap));
};

const buildAreaStandings = (
  actionStripItems: AgentInterfaceContext["reportData"]["actionStripItems"],
  scores: { tightness: number; riskAppetite: number },
): AgentState["areas"] =>
  (actionStripItems ?? []).map((item) => {
    const area: DecisionArea = operatingLeverToDecisionArea[item.lever];
    const pause = item.pauseConditions ?? [];
    const resume = item.resumeConditions ?? [];
    const state = areaStateAt({ pause, resume }, scores);
    let nextLine: AgentState["areas"][number]["nextLine"] = null;
    if (state === "pause" && resume.length > 0) {
      // Restart requires every resume line to hold, so the furthest unmet line is what blocks restart.
      const blocking = resume.reduce((furthest, candidate) =>
        distanceToCondition(candidate, scores) > distanceToCondition(furthest, scores) ? candidate : furthest,
      );
      nextLine = {
        kind: "resume",
        score: blocking.metric,
        line: blocking.value,
        distance: distanceToCondition(blocking, scores),
      };
    } else if (state !== "pause" && pause.length > 0) {
      // Pause triggers when any pause line is crossed, so the nearest pause line is what flips next.
      const nearest = pause.reduce((closest, candidate) =>
        distanceToCondition(candidate, scores) < distanceToCondition(closest, scores) ? candidate : closest,
      );
      nextLine = {
        kind: "pause",
        score: nearest.metric,
        line: nearest.value,
        distance: distanceToCondition(nearest, scores),
      };
    }
    return {
      area,
      label: decisionAreaLabel(area),
      state,
      action: item.areaActionNow,
      nextLine,
      // From the standing above: the report's own items are built without scores, so they carry none.
      holdLimit: describeHoldLimit(area, state === "pause") ?? null,
    };
  });

export const buildAgentState = (
  { reportData, degraded, postureState }: AgentInterfaceContext,
  now = new Date(),
): AgentState => {
  const { assessment, treasury, reportDynamics, actionStripItems } = reportData;
  const confidence = {
    label: postureState.currentState.confidenceLabel,
    percent: postureState.currentState.confidencePercent,
  };
  const scores = { tightness: assessment.scores.tightness, riskAppetite: assessment.scores.riskAppetite };
  const rails = buildSharedCorridorRails(actionStripItems ?? [], scores);
  const basis = comparisonBasis(reportDynamics.comparedWith);
  const recordDate = treasury.record_date ?? treasury.fetched_at;
  const days = reportDynamics.comparedWith ? daysBetween(reportDynamics.comparedWith.recordDate, recordDate) : null;
  const isFallback = isSavedCopy(treasury);
  const readiness = assessPublishReadiness({
    degraded,
    isFallback,
    isLive: treasury.isLive,
    fallbackReason: treasury.fallback_reason,
    macroSeries: reportData.macroSeries,
    recordDate,
    now,
  });
  const sourcesBehind = summarizeSourcesBehind(reportData.sourceHealth);
  const recordAgeDays = daysBetween(recordDate, now.toISOString()) ?? 0;

  const scoreState = (metric: "tightness" | "riskAppetite"): AgentState["scores"]["tightness"] => {
    const value = scores[metric];
    const rail = rails.find((candidate) => candidate.metric === metric);
    const delta = findSignalDelta(reportDynamics, metric);
    const changeLine = metric === "tightness" ? assessment.thresholds.tightnessRegime : assessment.thresholds.riskAppetiteRegime;
    return {
      label: ruleMetricLabel[metric],
      value,
      meaning: signalReadingMeaning(metric, value),
      pause: rail ? { ...positionAgainst(value, rail.guardrail), met: rail.guardrailTripped } : null,
      resume:
        rail && rail.clearsAt !== undefined
          ? { ...positionAgainst(value, rail.clearsAt), met: Boolean(rail.clearHolds) }
          : null,
      change: positionAgainst(value, changeLine),
      previous: delta === null ? null : roundToTenth(value - delta),
      delta: delta === null ? null : roundToTenth(delta),
      perWeek: delta === null || !days ? null : roundToTenth((delta * 7) / days),
      moved: listScoreMovementParts(metric, reportDynamics.movement?.[metric]),
    };
  };

  const decisionMovement = buildDecisionMovementForReport({ assessment, reportDynamics, actionStripItems });
  const tightness = scoreState("tightness");
  const riskAppetite = scoreState("riskAppetite");
  const conditionsMeaning = lowerFirst((REGIME_WEATHER_RATIONALES[assessment.regime].split(". ")[0] ?? "").replace(/\.$/, ""));
  const label = postureState.currentState.postureLabel;
  const endpoints = buildAgentEndpoints(siteUrl);

  return {
    version: "v1",
    generatedAt: now.toISOString(),
    recordDate,
    headline: [
      `${label} (${conditionsMeaning}), ${formatMarginStamp(confidence.label).toLowerCase()}, reading of ${recordDate}.`,
      `${scoreHeadline(tightness)}; ${lowerFirst(scoreHeadline(riskAppetite))}.`,
      readiness.ok ? "The reading is live and current." : `Do not automate on this: ${readiness.reason}`,
      /* A live reading can still carry an old source: the startup figures are updated by hand. */
      ...(readiness.ok && sourcesBehind.detail ? [sourcesBehind.detail] : []),
    ].join(" "),
    freshness: {
      fetchedAt: treasury.fetched_at,
      recordAgeDays,
      live: treasury.isLive === true,
      fallback: isFallback,
      nextCallDue: nextWeeklyCallDue(now),
    },
    automation: { ready: readiness.ok, refusal: readiness.ok ? null : readiness.reason },
    conditions: { key: assessment.regime, label, meaning: conditionsMeaning },
    confidence: { ...confidence, meaning: CONFIDENCE_MEANING },
    scores: { tightness, riskAppetite },
    change: {
      direction: reportDynamics.directionLabel,
      regimeChanged: reportDynamics.regimeChanged,
      comparedWith: reportDynamics.comparedWith ?? null,
      days,
      note: describeScoreMovementCaveat(reportDynamics.movement, basis),
      summary: decisionMovement?.sentence ?? null,
      crossed: (decisionMovement?.groups ?? []).map((group) => ({
        moved: group.kind,
        areas: group.areas,
        because: group.crossed.map((line) => ({ score: line.metric, line: line.value, direction: line.direction })),
      })),
    },
    guidance: buildAgentGuidance({ reportData, postureState }),
    areas: buildAreaStandings(actionStripItems, scores),
    scoringBasis: toScoringBasisPayload(reportData.scoringBasis),
    use: buildUseConstraint(),
    links: {
      brief: endpoints.brief,
      full: `${endpoints.agent}?cadence=weekly`,
      trust: `${siteUrl}/signals`,
    },
  };
};

export const buildAgentStateResponse = async (route = "agent-state") =>
  buildAgentState(await loadAgentInterfaceContext(route));
