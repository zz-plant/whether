/**
 * Whether the week's claims say the same thing everywhere the live site prints them
 * (docs/claims-ledger.md).
 *
 * `tests/repoRules/weeklyClaimParity.test.tsx` holds the surfaces together on fixture weeks. This asks
 * the same of the week that is live, in production, on production's own data and caches. A
 * scheduled Claude routine did it until 2026-12-22, which made the check depend on that
 * account having usage left on a Monday night, and it kept asking for `/api/embed` after the
 * route was gone.
 *
 * The caller supplies `serve`: the Worker passes its own handler, so every surface is read as
 * a visitor gets it, with no request leaving the Worker (`worker/index.ts`).
 */
import { z } from "zod";
import { ENGINE_VERSION } from "../regimeEngine";
import { formatDateUTC } from "../formatters";
import { getPublishedBriefs, type PublishedBrief } from "../report/brief/publishedBriefs";
import { findWeeklyComparisonReading } from "../report/changes/comparisonReading";

type ServeSurface = (path: string) => Promise<Response>;

type CheckResult = { ok: boolean; error?: string };

/** What one surface says for each claim it prints. A claim it does not print is absent. */
type SurfaceClaims = { surface: string; claims: Partial<Record<ClaimName, string>> };

const CLAIM_LABELS = {
  conditions: "conditions",
  guidance: "the guidance",
  scores: "the two scores",
  recordDate: "the data's date",
  confidence: "room before a change",
  changesIf: "what would change the guidance",
} as const;
type ClaimName = keyof typeof CLAIM_LABELS;

const agentStateSchema = z.object({
  recordDate: z.string(),
  conditions: z.object({ label: z.string() }),
  confidence: z.object({ label: z.string() }),
  scores: z.object({ tightness: z.object({ value: z.number() }), riskAppetite: z.object({ value: z.number() }) }),
  change: z.object({ comparedWith: z.object({ recordDate: z.string() }).nullable() }),
  guidance: z.object({ call: z.string() }),
});
const cliStatusSchema = z.object({
  regime: z.string(),
  confidence: z.object({ label: z.string() }),
  call: z.object({ summary: z.string() }),
});
const decisionSchema = z.object({ action: z.string(), stance: z.string(), confidence: z.string(), reversalTrigger: z.string() });
const scoresSchema = z.object({ tightness: z.number(), riskAppetite: z.number(), confidence: z.string(), recordDate: z.string() });

const ENTITIES: Record<string, string> = { "&#x27;": "'", "&#39;": "'", "&quot;": '"', "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": " " };
const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#x27|#39|quot|amp|lt|gt|nbsp);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, " ")
    .trim();

const scorePair = (tightness: number, riskAppetite: number) => `${tightness} and ${riskAppetite}`;

const readText = async (serve: ServeSurface, path: string) => {
  const response = await serve(path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.text();
};

const readJson = async <T>(serve: ServeSurface, path: string, schema: z.ZodType<T>): Promise<T> => {
  const parsed = schema.safeParse(JSON.parse(await readText(serve, path)));
  if (!parsed.success) throw new Error(`${path} no longer has the fields this check reads`);
  return parsed.data;
};

/** The first capture of `pattern`, or a failure naming the surface: a claim that vanished is news too. */
const capture = (text: string, pattern: RegExp, surface: string, claim: string) => {
  const value = pattern.exec(text)?.[1]?.trim();
  if (!value) throw new Error(`${surface} no longer prints ${claim}`);
  return value;
};

const readSurfaces = async (serve: ServeSurface) => {
  /* One at a time: each may render a page, and the isolate's memory is shared with the run. */
  const agent = await readJson(serve, "/api/agent?view=state", agentStateSchema);
  const cli = await readJson(serve, "/api/cli/status", cliStatusSchema);
  const decision = await readJson(serve, "/api/decision", decisionSchema);
  const scores = await readJson(serve, "/api/scores", scoresSchema);
  const brief = await readText(serve, "/brief.md");
  const home = await readText(serve, "/");

  const surfaces: SurfaceClaims[] = [
    {
      surface: "/api/agent",
      claims: {
        conditions: agent.conditions.label,
        guidance: agent.guidance.call,
        scores: scorePair(agent.scores.tightness.value, agent.scores.riskAppetite.value),
        recordDate: formatDateUTC(agent.recordDate),
        confidence: agent.confidence.label,
      },
    },
    { surface: "/api/cli/status", claims: { conditions: cli.regime, guidance: cli.call.summary, confidence: cli.confidence.label } },
    {
      surface: "/api/decision",
      claims: { conditions: decision.stance, guidance: decision.action, confidence: decision.confidence, changesIf: decision.reversalTrigger },
    },
    {
      surface: "/api/scores",
      claims: { scores: scorePair(scores.tightness, scores.riskAppetite), recordDate: scores.recordDate, confidence: scores.confidence },
    },
    {
      surface: "/brief.md",
      claims: {
        conditions: capture(brief, /^> \*\*Conditions:\*\* (\w+)/m, "/brief.md", "the conditions"),
        guidance: capture(brief, /^## This Week's Guidance\n+(.+)$/m, "/brief.md", "the guidance"),
        recordDate: formatDateUTC(capture(brief, /^# .*?(\d{4}-\d{2}-\d{2})/m, "/brief.md", "the data's date")),
        changesIf: capture(brief, /^\*\*Conditions change if:\*\* (.+)$/m, "/brief.md", "what would change the guidance"),
      },
    },
  ];

  /* The homepage's headline is the guidance without its opening sentence on direction, so it is
     held to closing the guidance rather than to equalling it. */
  const headline = plainText(capture(home, /<h1[^>]*>([\s\S]*?)<\/h1>/, "the homepage", "a headline"));
  const guidance = agent.guidance.call;
  surfaces.push({ surface: "the homepage", claims: { guidance: guidance.includes(headline) ? guidance : headline } });

  return { agent, surfaces };
};

const listDisagreements = (surfaces: readonly SurfaceClaims[]): string[] => {
  const [first] = surfaces;
  if (!first) return [];
  const names = Object.keys(CLAIM_LABELS).filter((name): name is ClaimName => name in CLAIM_LABELS);
  return names.flatMap((name) => {
    const printed = surfaces.flatMap(({ surface, claims }) => (claims[name] === undefined ? [] : [{ surface, value: claims[name] }]));
    const [reference] = printed;
    const other = printed.find(({ value }) => value !== reference?.value);
    return reference && other
      ? [`${CLAIM_LABELS[name]}: ${reference.surface} says "${reference.value}", ${other.surface} says "${other.value}"`]
      : [];
  });
};

/** The brief this week should be compared with, when the archive holds one, and is not. */
const checkComparison = (agent: z.infer<typeof agentStateSchema>, briefs: readonly PublishedBrief[]): string[] => {
  /* Only a record this engine scored: one that must be scored again needs the engine, and the
     page then names the same record's date. */
  const expected = findWeeklyComparisonReading(
    briefs.filter((brief) => brief.scores?.engineVersion === ENGINE_VERSION),
    agent.recordDate,
    ENGINE_VERSION,
    () => {
      throw new Error("a record this engine scored is never scored again");
    },
  );
  const actual = agent.change.comparedWith?.recordDate.slice(0, 10) ?? null;
  return expected && actual !== expected.recordDate.slice(0, 10)
    ? [`the week is compared with ${actual ? formatDateUTC(actual) : "nothing"}, not last week's brief of ${formatDateUTC(expected.recordDate)}`]
    : [];
};

/** Long enough for a page the first read found out of date to be rebuilt behind it. */
const SECOND_READ_DELAY_MS = 15_000;

export const checkWeeklyClaims = async (
  serve: ServeSurface,
  {
    briefs = getPublishedBriefs(),
    wait = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: { briefs?: readonly PublishedBrief[]; wait?: (ms: number) => Promise<void> } = {},
): Promise<CheckResult> => {
  const read = async () => {
    try {
      const { agent, surfaces } = await readSurfaces(serve);
      return [...listDisagreements(surfaces), ...checkComparison(agent, briefs)];
    } catch (error) {
      return [error instanceof Error ? error.message : String(error)];
    }
  };
  /* Pages are cached for minutes and rebuilt after they are asked for, so the first read of a
     new reading can meet an old page. Only a disagreement that outlives the rebuild counts. */
  if ((await read()).length === 0) return { ok: true };
  await wait(SECOND_READ_DELAY_MS);
  const problems = await read();
  return problems.length === 0 ? { ok: true } : { ok: false, error: problems.join("; ") };
};
