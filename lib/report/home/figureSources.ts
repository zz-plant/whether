import type { RuleConditionMetric } from "../decisions/boundedDecisionRules";

/**
 * Where each number on the brief comes from (2026-12-22): point at a figure and the page says
 * what it is, its source and its date (`app/components/home/FigureSources.tsx`).
 *
 * A figure is read where it stands, from its own sentence, so a component that prints a new one
 * needs no markup. The facts are the reading's own (`buildHomeChecks`): its scores, the rules'
 * lines, the rates and their series. A wrong source is worse than none, so a number that fits
 * two facts, or none, resolves to null and the page stays quiet about it.
 */
export type FigureInput = { key: string; name: string; value: string; source: string; href: string | null; when: string };

type MetricFacts = {
  score: number;
  /** What the score starts from: "the US 1-month rate, 4.31%". */
  basis: string | null;
  /** The earlier reading's score and its day. */
  previous: { value: number; when: string } | null;
  /** The score this week's published brief printed, where a later figure moved it. */
  published: { value: number; when: string } | null;
  /** The score with the inputs the reading leaves out. */
  counted: number | null;
  lines: { value: number; name: string }[];
  /** The figures on the way to the score, as the page prints them. */
  steps: string[];
};

export type FigureFacts = {
  /** The day the rates were published for: "Dec 18, 2026". */
  asOf: string;
  metrics: Record<RuleConditionMetric, MetricFacts>;
  inputs: FigureInput[];
};

/** What the page says about one figure. */
export type FigureSource = { what: string; source: string; href: string | null; when: string };

/** A figure where it stands. */
export type FigurePlace = {
  /** The words of its sentence, row or label. */
  text: string;
  start: number;
  end: number;
  /** The signal row or input it is printed in, by its key. */
  signal?: string | null;
  /** The words around its sentence, for a label that does not name its score. */
  around?: string;
  /** Printed in the section on the record. */
  record?: boolean;
};

const METRIC_NAME: Record<RuleConditionMetric, string> = { tightness: "Funding pressure", riskAppetite: "Risk appetite" };
const RULES = { source: "Whether's scoring rules", href: "/signals#formula-reference", when: "The same every week" } as const;
const RECORD = { source: "Whether's record of past months", href: "/history", when: "Updated each month" } as const;

const FIGURE = /[−-]?\d+(?:,\d{3})*(?:\.\d+)?%?/g;
/* A date, a week's number, a choice of the reader's own and a typed plan are not figures of the site's. */
const NOT_A_FIGURE = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}(?:, \d{4})?|\b(?:19|20)\d{2}(?:-W?\d+)*\b|[<]?\d+(?:–\d+|\+)?\s*mo\b|\$[\d,.]+[a-zA-Z]*(?: each)?|\d+[- ](?:month|year|slide)(?:\b(?! (?:moves|readings)))|\bNo\. \S+|\b0–100\b|\b[Ll]ast ~?\d+ (?:months|days)/g;

const spans = (pattern: RegExp, text: string) => [...text.matchAll(pattern)].map((match) => [match.index, match.index + match[0].length] as const);

/** Every number in a run of text that could be a figure of the site's. */
export const findFigures = (text: string): { start: number; end: number }[] => {
  const skipped = spans(NOT_A_FIGURE, text);
  return spans(FIGURE, text)
    .filter(([start, end]) => !skipped.some(([from, to]) => start < to && end > from))
    /* A dash between two figures is a range's; only a sign that opens one is its own. */
    .map(([start, end]) => ({ start: /[-−]/.test(text[start] ?? "") && /\d/.test(text[start - 1] ?? "") ? start + 1 : start, end }));
};

const lastMetric = (text: string): RuleConditionMetric | null => {
  const at = { tightness: text.toLowerCase().lastIndexOf("funding pressure"), riskAppetite: text.toLowerCase().lastIndexOf("risk appetite") };
  if (at.tightness < 0 && at.riskAppetite < 0) return null;
  return at.tightness > at.riskAppetite ? "tightness" : "riskAppetite";
};
const firstMetric = (text: string): RuleConditionMetric | null => {
  const found = /funding pressure|risk appetite/i.exec(text)?.[0].toLowerCase();
  return found ? (found === "risk appetite" ? "riskAppetite" : "tightness") : null;
};
const isMetric = (key: string | null | undefined): key is RuleConditionMetric => key === "tightness" || key === "riskAppetite";

const resolveMetricFigure = (metric: RuleConditionMetric, token: string, before: string, after: string, facts: FigureFacts): FigureSource | null => {
  const { score, basis, previous, published, counted, lines, steps } = facts.metrics[metric];
  const name = METRIC_NAME[metric];
  const value = Number(token.replace("−", "-").replace(/,/g, ""));
  const line = lines.find((entry) => entry.value === value);
  const scored = { source: basis ? `Worked out from ${basis}` : "Whether's scoring rules", href: "/signals#formula-reference", when: facts.asOf };
  if (/^\s*(?:pts?|points?)\b/.test(after)) return { what: `Points between ${name.toLowerCase()} and a line`, ...scored };
  if (/\bof\s*$/.test(before) && value === 100) return { what: `The top of ${name.toLowerCase()}'s scale`, ...RULES };
  const asLine = line ? { what: `${name}'s ${line.name}`, ...RULES } : null;
  const asScore = value === score ? { what: `${name} this week`, ...scored } : null;
  if (asLine && asScore) return /\b(?:above|below|at|clear|line|past)\s*$/i.test(before) ? asLine : /\b(?:now|is|to)\s*\(?$/i.test(before) || before === "" ? asScore : null;
  if (asLine ?? asScore) return asLine ?? asScore;
  if (value === counted) return { what: `${name} with the startup-market inputs counted`, source: "Worked out from every input we check", href: "/trust/inputs", when: facts.asOf };
  if (value === published?.value) return { what: `${name} in this week's published brief`, source: "Whether's published record", href: "/history", when: published.when };
  if (value === previous?.value) return { what: `${name} at the earlier reading`, source: "Whether's published record", href: "/history", when: previous.when };
  if (steps.includes(token)) return { what: `A step in ${name.toLowerCase()}'s sum`, ...scored };
  return null;
};

const ofInput = (input: FigureInput, what = input.name): FigureSource => ({ what, source: input.source, href: input.href, when: input.when });

export const resolveFigure = (place: FigurePlace, facts: FigureFacts): FigureSource | null => {
  const { text, start, end, signal, around = "", record = false } = place;
  if (!findFigures(text).some((figure) => figure.start === start && figure.end === end)) return null;
  const token = text.slice(start, end);
  const before = text.slice(0, start);
  const after = text.slice(end);
  const metrics = ["tightness", "riskAppetite"] as const;

  /* A sum: its rates, its answer, and the formula's own constants. */
  if (/[×÷]/.test(text)) {
    const metric: RuleConditionMetric = text.includes("×") && !text.includes("÷") ? "tightness" : "riskAppetite";
    const last = /=\s*$/.test(before) || /capped at\s*$/.test(before);
    if (last && Number(token) === facts.metrics[metric].score) return resolveMetricFigure(metric, token, "", "", facts);
    const input = facts.inputs.find((entry) => entry.value.replace("%", "") === token && token.includes("."));
    return input ? ofInput(input) : { what: `A step in ${METRIC_NAME[metric].toLowerCase()}'s sum`, ...RULES };
  }

  /* An input's own row: every reading on it is that series'. */
  const row = signal && !isMetric(signal) ? facts.inputs.find((input) => input.key === signal) : undefined;
  if (row) {
    if (/\b(?:above|below)\s*$/.test(before)) return { what: `The line ${row.name} is judged against`, ...RULES };
    if (/\brises?\s*$|\bfalls?\s*$/.test(before)) return { what: `The move in ${row.name} that would change conditions`, ...RULES };
    if (token === row.value.replace("%", "") || token === row.value) return ofInput(row);
    /* A whole number on the row counts readings or months; only a decimal is another reading. */
    return token.includes(".") ? { ...ofInput(row, `Another reading of ${row.name}`), when: `By ${row.when}` } : null;
  }

  if (/^\s*percentage points?\b/.test(after)) return { what: "The move in a rate that would change conditions", ...RULES, when: facts.asOf };

  /* A rate: this week's, by its exact value, or the one that meets a line. */
  if (token.endsWith("%")) {
    const matches = facts.inputs.filter((input) => input.value === token);
    const named = matches.find((input) => around.includes(input.name) || text.includes(input.name)) ?? (matches.length === 1 ? matches[0] : undefined);
    if (named) return ofInput(named);
    if (/ceiling|headline number/.test(after)) return { what: "The rate where funding pressure tops out", ...RULES };
    return /\brate|ceiling|starts|[(]$/i.test(before + after) ? { what: "The rate that meets a line", ...RULES } : null;
  }

  /* The score its own words name; a label that names none goes by what surrounds it, and only
     where a single score has that figure. */
  const named = lastMetric(before) ?? (isMetric(signal) ? signal : null) ?? firstMetric(after);
  const readAs = (metric: RuleConditionMetric) => resolveMetricFigure(metric, token, before, after, facts) ?? [];
  const nearby = lastMetric(around);
  const either = metrics.flatMap(readAs);
  const found = named ? [readAs(named)].flat() : either.length === 1 ? either : nearby ? [readAs(nearby)].flat() : [];
  const counts = record || /\bmonths?\b|\btimes\b/i.test(text);
  /* "4 of 5 areas" and "Earlier stretches lasted 47 months": a count that happens to equal a score is a count. */
  if (/^\s*(?:of \d+ )?areas\b/.test(after) || /\d of $/.test(before) && /^\s*areas\b/.test(after)) return { what: "Areas this week's scores put on hold", ...RULES, when: facts.asOf };
  if (counts && /^(?:\s*(?:,|and|to|of)\s*\d+)*\s*(?:of the|months?\b|earlier times|one-month moves)/i.test(after)) return { what: "A count of past months", ...RECORD };
  if (found.length === 1) return found[0] ?? null;
  if (counts && found.length === 0 && !token.includes(".")) return { what: "A count of past months", ...RECORD };
  if (found.length === 0 && /\.\d\d$/.test(token)) {
    const gap = facts.inputs.filter((input) => input.value === token);
    if (gap.length === 1 && gap[0]) return ofInput(gap[0]);
  }
  return null;
};
