import { z } from "zod";
import { loadAgentInterfaceContext } from "../agentInterface";
import { COMPANIES, findCompanyBySlugOrTicker } from "../companies/companyRegistry";
import { pilotPeerGrowth, readCompanyRecord } from "../companies/companyFilingStore";
import { buildRestructuringHeatIndex } from "../companies/restructuringIndex";
import { sha256Hex } from "../crypto";
import { buildCounterevidenceView } from "../report/signals/counterevidenceSummary";
import { latestPublishedBrief } from "../report/brief/publishedBriefs";
import { assessDecisionStaleness } from "../report/decisions/decisionStaleness";
import { evaluatePortfolioHealth } from "../report/company/portfolioMatrix";
import { getSectorOverlay, SECTOR_KEYS } from "../report/company/sectorOverlays";
import { buildUseConstraint } from "../report/wording/useConstraint";
import { buildCanonicalUrl } from "../seo";
import { lowerCasedInput, regimeInput, textInput } from "./inputs";
import { defineTool } from "./registry";

const REGIME_ARGUMENT =
  "A regime by key (SCARCITY, DEFENSIVE, VOLATILE, EXPANSION) or by its name on the site (Freezing, Cloudy, Stormy, Sunny), in any case.";

const todayContext = () => loadAgentInterfaceContext("/api/mcp");
const todayAssessment = async () => (await todayContext()).reportData.assessment;
const used = <Value extends string | number>(value: Value, from: "given" | "today" | "assumed") => ({ value, from });

export const EXTENDED_AGENT_TOOLS = [
  defineTool({
    name: "get_company_filings",
    title: "Get SEC company filings and 8-K restructurings",
    description:
      "Reads latest SEC EDGAR filings, revenue growth, operating margins, and Item 2.05 restructuring 8-K notices for the 50 tracked public tech/enterprise companies from KV or the bundled snapshot. Pass a company slug or ticker for one company, or omit it for the peer median and recent restructuring summary.",
    input: {
      company: textInput.optional().describe("Company slug, ticker, or name (e.g. 'snowflake', 'SNOW', 'microsoft'). Omit for the full peer summary."),
      restructuringsOnly: z.boolean().optional().describe("When omitting company, return only companies with recent Item 2.05 restructuring filings."),
    },
    example: { company: "SNOW" },
    run: async ({ company, restructuringsOnly }) => {
      const peerGrowth = pilotPeerGrowth();
      if (company) {
        const entry = findCompanyBySlugOrTicker(company);
        if (!entry) {
          throw new Error(
            `Company '${company}' not found. Available tickers: ${COMPANIES.map((c) => c.ticker).join(", ")}`,
          );
        }
        const filing = await readCompanyRecord(entry);
        return {
          company: entry,
          filing,
          peerGrowth,
          permalink: buildCanonicalUrl(`/companies/${entry.slug}`),
        };
      }
      const records = await Promise.all(
        COMPANIES.map(async (entry) => ({ entry, filing: await readCompanyRecord(entry) })),
      );
      const summaries = records
        .filter(({ filing }) => !restructuringsOnly || (filing?.restructurings.length ?? 0) > 0)
        .map(({ entry, filing }) => ({
          slug: entry.slug,
          name: entry.name,
          ticker: entry.ticker,
          periodEnd: filing?.periodEnd ?? null,
          revenueGrowth: filing?.revenueGrowth ?? null,
          restructuringCount: filing?.restructurings.length ?? 0,
          latestRestructuring: filing?.restructurings[0] ?? null,
          permalink: buildCanonicalUrl(`/companies/${entry.slug}`),
        }));
      const withRestructurings = records.filter(({ filing }) => (filing?.restructurings.length ?? 0) > 0).length;
      return {
        trackedCompanies: COMPANIES.length,
        companiesWithRestructurings: withRestructurings,
        peerGrowth,
        companies: summaries,
      };
    },
  }),
  defineTool({
    name: "audit_decision_trail",
    title: "Audit a decision memory trail against today's conditions",
    description:
      "Evaluates a list of recorded operating decisions and their follow-up statuses against today's conditions, returning per-decision staleness verdicts (HOLDS / WATCH / RECONSIDER), review-trail coverage, a compliance-ready Markdown report, and a deterministic SHA-256 digest.",
    input: {
      decisions: z.array(
        z.object({
          id: z.string().min(1).max(80).optional(),
          title: z.string().min(1).max(200),
          recordedDate: z.string().min(4).max(32),
          recordedTightness: z.number().min(0).max(100),
          recordedRiskAppetite: z.number().min(0).max(100),
          owner: z.string().max(120).optional(),
          department: z.string().max(60).optional(),
          followUpStatus: z.enum(["continued", "changed", "deferred"]).optional(),
          followUpNote: z.string().max(400).optional(),
          runwayFloorMonths: z.number().min(0).optional(),
          currentRunwayMonths: z.number().min(0).optional(),
        }),
      ).min(1).max(50).describe("Recorded decisions to audit against today's reading."),
    },
    example: {},
    run: async ({ decisions }) => {
      const { reportData } = await todayContext();
      const { scores, thresholds, regime } = reportData.assessment;
      const recordDate = reportData.treasury.record_date;
      const audited = decisions.map((decision, index) => {
        const staleness = assessDecisionStaleness(
          {
            tightness: decision.recordedTightness,
            riskAppetite: decision.recordedRiskAppetite,
            tightnessThreshold: thresholds.tightnessRegime,
            riskAppetiteThreshold: thresholds.riskAppetiteRegime,
            ...(decision.runwayFloorMonths !== undefined ? { runwayFloorMonths: decision.runwayFloorMonths } : {}),
          },
          {
            tightness: scores.tightness,
            riskAppetite: scores.riskAppetite,
            ...(decision.currentRunwayMonths !== undefined ? { runwayMonths: decision.currentRunwayMonths } : {}),
          },
        );
        return {
          id: decision.id ?? `decision-${index + 1}`,
          title: decision.title,
          recordedDate: decision.recordedDate,
          owner: decision.owner ?? null,
          department: decision.department ?? null,
          followUpStatus: decision.followUpStatus ?? null,
          followUpNote: decision.followUpNote ?? null,
          needsFollowUp: staleness.verdict !== "STAND" && !decision.followUpStatus,
          ...staleness,
        };
      });
      const counts = {
        total: audited.length,
        stands: audited.filter((item) => item.verdict === "STAND").length,
        watch: audited.filter((item) => item.verdict === "WATCH").length,
        reconsider: audited.filter((item) => item.verdict === "RECONSIDER").length,
        unreviewedActionable: audited.filter((item) => item.needsFollowUp).length,
      };
      const lines = [
        `# Decision Memory Audit Trail (${recordDate})`,
        "",
        `- **Current regime:** ${regime} (Funding pressure ${scores.tightness}, Risk appetite ${scores.riskAppetite})`,
        `- **Summary:** ${counts.total} decisions — ${counts.stands} stand, ${counts.watch} watch, ${counts.reconsider} reconsider (${counts.unreviewedActionable} awaiting follow-up)`,
        "",
        ...audited.map((item) => {
          const followUp = item.followUpStatus
            ? `Follow-up: ${item.followUpStatus}${item.followUpNote ? ` (${item.followUpNote})` : ""}`
            : item.needsFollowUp
              ? "Follow-up: **pending**"
              : "Follow-up: none required";
          return `- **${item.verdict}** — ${item.title} (recorded ${item.recordedDate}). ${item.why} ${followUp}`;
        }),
      ];
      const markdown = lines.join("\n");
      const digestSha256 = await sha256Hex(JSON.stringify({ recordDate, regime, scores, audited }));
      return {
        recordDate,
        regime,
        currentScores: { tightness: scores.tightness, riskAppetite: scores.riskAppetite },
        counts,
        audited,
        digestSha256,
        markdown,
        use: buildUseConstraint(),
      };
    },
  }),
  defineTool({
    name: "get_sector_overlay",
    title: "Get sector-specific efficiency benchmarks and guardrails",
    description:
      "Returns bounded operating guidance and efficiency benchmarks (CAC payback cap, burn-multiple cap, ARR-per-employee floor) for B2B SaaS, Consumer, or DeepTech / AI Infrastructure under today's or a given regime.",
    input: {
      sector: z.preprocess(lowerCasedInput, z.enum(SECTOR_KEYS)).describe("Sector key: b2b-saas, consumer, or deeptech-ai."),
      regime: regimeInput.optional().describe(`Optional regime override. ${REGIME_ARGUMENT} Defaults to today's regime.`),
    },
    example: { sector: "b2b-saas" },
    run: async ({ sector, regime }) => {
      const targetRegime = regime ?? (await todayAssessment()).regime;
      return {
        ...getSectorOverlay(sector, targetRegime),
        regimeSource: used(targetRegime, regime ? "given" : "today"),
        use: buildUseConstraint(),
      };
    },
  }),
  defineTool({
    name: "evaluate_portfolio",
    title: "Evaluate a multi-company portfolio health matrix",
    description:
      "Runs runway, net-burn, capped burn-multiple, ARR-per-employee, and sector-overlay checks across a list of portfolio companies against today's conditions. Returns per-company risk bands (CRITICAL / WATCH / RESILIENT, NO_FIGURES for a company with no cash, spend, revenue or runway, or NOT_ENOUGH_FIGURES when cash or spend is missing and no runway can be worked out), flags, next actions, and ready-to-paste Markdown and CSV tables.",
    input: {
      companies: z.array(
        z.object({
          name: z.string().min(1).max(120),
          stage: z.enum(["seed", "series-a", "growth", "bootstrapped"]).optional(),
          sector: z.enum(SECTOR_KEYS).optional(),
          cashUsd: z.number().min(0).optional(),
          monthlySpendUsd: z.number().min(0).optional(),
          monthlyRevenueUsd: z.number().min(0).optional(),
          runwayMonths: z.number().min(0).optional(),
          headcount: z.number().int().positive().optional(),
        }),
      ).min(1).max(100).describe("Portfolio companies to evaluate against today's reading."),
    },
    example: {},
    run: async ({ companies }) => {
      const { reportData } = await todayContext();
      return {
        ...evaluatePortfolioHealth(reportData.assessment, reportData.treasury.record_date, companies),
        use: buildUseConstraint(),
      };
    },
  }),
  defineTool({
    name: "get_restructuring_index",
    title: "Get the SEC 8-K Tech Restructuring Heat Index",
    description:
      "Returns the live Tech Restructuring Heat Index (ELEVATED / MODERATE / CALM) computed from SEC EDGAR Item 2.05 restructuring 8-K filings across the 50 tracked public tech companies, with peer median revenue growth and latest filings.",
    input: {},
    example: {},
    run: async () => ({
      ...(await buildRestructuringHeatIndex()),
      permalink: buildCanonicalUrl("/companies"),
      use: buildUseConstraint(),
    }),
  }),
  defineTool({
    name: "get_counterevidence",
    title: "Get source-backed counterevidence to this week's call",
    description:
      "Returns live, verifiable structural counter-signals from public Treasury/FRED inputs that lean against today's standing call, merged with any Clef-reviewed counterevidence packet from the latest frozen brief, plus the canonical reconsideration line.",
    input: {},
    example: {},
    run: async () => {
      const { reportData } = await todayContext();
      return {
        ...buildCounterevidenceView({
          assessment: reportData.assessment,
          recordDate: reportData.treasury.record_date,
          frozenPacket: latestPublishedBrief?.counterevidence,
        }),
        permalink: buildCanonicalUrl("/signals#counterevidence"),
        use: buildUseConstraint(),
      };
    },
  }),
];
