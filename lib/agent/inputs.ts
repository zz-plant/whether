import { z } from "zod";
import type { CompanyFinancialProfile, DecisionCategory, LifecycleStage } from "../decisionShield";
import { PLAN_DEPARTMENTS } from "../planCommitment";
import type { SignalKey } from "../ingestion/types";
import type { RegimeKey } from "../regimeEngineCore";
import { REGIME_LABELS } from "../regimePresentation";
import { labelChoices } from "./registry";

/**
 * What an agent may pass a tool, and what it is told when it passes something else.
 *
 * The tools took a regime as free text and answered an unknown one with a success:
 * `get_context` with "SUNNY", the word the page itself prints for EXPANSION, came back as
 * zero weeks active and no history, which reads as a finding. A cadence the server did not
 * know quietly became weekly. And every refusal said what was missing without saying what
 * was allowed, so the only way to learn the vocabulary was to guess.
 *
 * So the vocabulary lives here once, in the words a caller may plausibly send (the engine
 * key or the word the site prints, in any case), and every refusal carries the values that
 * would have been accepted. What is accepted is wider than what is returned: outputs stay on
 * the keys.
 */

export const REGIME_KEYS = ["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"] as const satisfies readonly RegimeKey[];

export const SIGNAL_KEYS = [
  "TREASURY_1M",
  "TREASURY_3M",
  "TREASURY_2Y",
  "TREASURY_10Y",
  "BBB_CREDIT_SPREAD",
  "HY_CREDIT_SPREAD",
  "CPI_YOY",
  "UNEMPLOYMENT_RATE",
  "CHICAGO_FCI",
  "VIX_INDEX",
] as const satisfies readonly SignalKey[];

const LIFECYCLE_STAGES = ["DISCOVERY", "GROWTH", "SCALE", "MATURE"] as const satisfies readonly LifecycleStage[];

export const lowerCasedInput = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : value);

const upperCased = (value: unknown) => (typeof value === "string" ? value.trim().toUpperCase() : value);

/**
 * A regime by its engine key ("EXPANSION") or by the word the site prints for it ("Sunny"), in
 * any case. A refusal lists each key with its word, "SCARCITY (Freezing)", so a caller who only
 * knows the page's word finds it.
 */
export const regimeInput = labelChoices(
  z.preprocess((value) => {
    const wanted = upperCased(value);
    return REGIME_KEYS.find((key) => key === wanted || REGIME_LABELS[key].toUpperCase() === wanted) ?? value;
  }, z.enum(REGIME_KEYS)),
  (choice) => {
    const key = REGIME_KEYS.find((candidate) => candidate === choice);
    return key ? `${key} (${REGIME_LABELS[key]})` : choice;
  },
);

export const signalKeyInput = z.preprocess(upperCased, z.enum(SIGNAL_KEYS));

export const lifecycleInput = z.preprocess(upperCased, z.enum(LIFECYCLE_STAGES));

const DECISION_CATEGORIES = [
  "HIRING",
  "ROADMAP",
  "PRICING",
  "INFRASTRUCTURE",
  "M_AND_A",
  "GEOGRAPHIC_EXPANSION",
  "RESTRUCTURING",
] as const satisfies readonly DecisionCategory[];

export const decisionCategoryInput = z.preprocess(upperCased, z.enum(DECISION_CATEGORIES));

/**
 * A finite number, sent as a number or as text (a query parameter is always text). Zero is a
 * value: the plain-GET shim tested the parsed number for truth and refused `riskAppetite=0`.
 * Blank text is not zero, though `Number("")` is (the FRED lesson): it is refused as text. A
 * tool never sees it, because an empty argument is not sent; the CLI's query string does.
 */
export const numberInput = z.preprocess(
  (value) => (typeof value === "string" && value.trim() !== "" ? Number(value.trim()) : value),
  z.number(),
);

const COMMITMENT_DIRECTIONS = ["COMMIT", "REDUCE"] as const;
const COMMITMENT_CADENCES = ["MONTHLY", "ANNUAL", "ONE_OFF"] as const;

/** More than a plan holds, and few enough that one call cannot be made to grade thousands. */
const MAX_COMMITMENTS = 20;

/* A model that fills a list argument sends it as a list or as the text of one; a query string can only send text. */
const parsedList = (value: unknown) => {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

/**
 * A plan as figures instead of words (#1778): what a caller's own model read out of a document it
 * is not going to send. Strict, so a field carrying the plan's wording is refused, not kept.
 */
export const planCommitmentsInput = z.preprocess(
  parsedList,
  z
    .array(
      z.strictObject({
        category: decisionCategoryInput.describe("The kind of decision. PRICING covers vendor deals and annual contracts as well as discounts. INFRASTRUCTURE covers office leases."),
        direction: z.preprocess(upperCased, z.enum(COMMITMENT_DIRECTIONS)).default("COMMIT").describe("COMMIT adds it; REDUCE pauses, defers or cuts it. Defaults to COMMIT."),
        amountUsd: numberInput.pipe(z.number().positive()).optional().describe("The amount in dollars, at the cadence given. Leave it out when the plan names none."),
        cadence: z.preprocess(upperCased, z.enum(COMMITMENT_CADENCES)).default("ONE_OFF").describe("How often the amount is paid. Defaults to ONE_OFF."),
        months: numberInput.pipe(z.number().int().min(1).max(12)).default(12).describe("Months a monthly amount runs in the first year. Defaults to 12."),
        headcount: numberInput.pipe(z.number().int().positive()).optional().describe("People added, or taken off by a REDUCE."),
        perPerson: z.boolean().default(false).describe("True when amountUsd is for each person."),
        department: z.preprocess(lowerCasedInput, z.enum(PLAN_DEPARTMENTS)).optional().describe("The department it belongs to."),
        reversible: z.boolean().default(false).describe("True when the terms let you undo it, such as month to month or contract to hire."),
        replacement: z.boolean().default(false).describe("True when a HIRING commitment only replaces people who left, and adds nobody."),
      }),
    )
    .min(1)
    .max(MAX_COMMITMENTS),
);

const BUSINESS_MODELS = ["VC_BACKED", "BOOTSTRAPPED"] as const satisfies readonly NonNullable<CompanyFinancialProfile["businessModel"]>[];

export const businessModelInput = z.preprocess(upperCased, z.enum(BUSINESS_MODELS));

export const textInput = z.string().min(1);
