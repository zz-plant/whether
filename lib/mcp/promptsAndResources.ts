import { AgentInputError, type AgentToolTransport } from "../agent/registry";
import { runAgentTool } from "../agent/tools";
import { formatIsoWeekSlug, parseIsoWeekSlug } from "../isoWeek";
import { findPublishedBrief, getPublishedBriefs } from "../report/publishedBriefs";

/**
 * MCP prompts and resources, over the same tools every transport serves.
 *
 * Tools are for a model to call; prompts and resources are for the person using the client.
 * A client shows prompts as commands ("/check-plan") and resources as things to attach, so
 * someone who never asks the model to call get_state can still bring this week's call into a
 * conversation. Neither adds data or logic: each one runs a tool from `lib/agent/tools.ts`
 * and is counted in telemetry as that tool, because it is that answer.
 *
 * Prompts carry their answer with them. `check-plan` runs stress_test_plan before the model
 * sees anything, so the verdict, the pause line and the restart line arrive as data rather
 * than as an instruction to go and call a tool the client may not allow.
 *
 * No subscriptions: the remote transport is stateless (a fresh server per request), so it has
 * nowhere to hold one. A client that wants to know when the call changes reads `get_state`'s
 * `freshness.nextCallDue` and comes back then.
 */

const JSON_MIME = "application/json";

/** How many frozen weeks `resources/list` names; every other week is reachable by the template. */
const LISTED_WEEKS = 8;

const STATE_URI = "whether://state";
const WEEKLY_BRIEF_URI = "whether://brief/weekly";
const WEEK_URI_PREFIX = "whether://weeks/";
const WEEK_URI_TEMPLATE = `${WEEK_URI_PREFIX}{week}`;

const asJson = (value: unknown) => JSON.stringify(value);

export const listWhetherResources = () => ({
  resources: [
    {
      uri: STATE_URI,
      name: "state",
      title: "This week's call",
      description:
        "The current conditions, each score against its pause and restart lines, the guidance and whether the data is current (about 3KB). The same answer as get_state.",
      mimeType: JSON_MIME,
    },
    {
      uri: WEEKLY_BRIEF_URI,
      name: "weekly-brief",
      title: "The full weekly brief",
      description: "Summary, decision delta, flip watch and provenance (about 22KB). The same answer as get_brief.",
      mimeType: JSON_MIME,
    },
    ...getPublishedBriefs()
      .slice(0, LISTED_WEEKS)
      .map((brief) => ({
        uri: `${WEEK_URI_PREFIX}${brief.slug}`,
        name: `week-${brief.slug}`,
        title: `Published brief, ${brief.recordDateLabel}`,
        description: `The frozen brief for ${brief.slug}, as published.`,
        mimeType: JSON_MIME,
      })),
  ],
});

export const listWhetherResourceTemplates = () => ({
  resourceTemplates: [
    {
      uriTemplate: WEEK_URI_TEMPLATE,
      name: "published-week",
      title: "A published week's brief",
      description: "The frozen brief for one published week, by slug (e.g. 2026-w41). The same answer as get_brief with week.",
      mimeType: JSON_MIME,
    },
  ],
});

/** Thrown for a URI or prompt this server does not have; the transport answers it as invalid params. */
export class McpItemRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpItemRequestError";
  }
}

/* A week as a client may fill the template ("2026-W5", "2026-w05"), in the slug the archive uses. */
const weekSlugFromUri = (uri: string): string | null => {
  let raw: string;
  try {
    raw = decodeURIComponent(uri.slice(WEEK_URI_PREFIX.length));
  } catch {
    return null; // Malformed percent-encoding is the caller's URI, not a fault.
  }
  const [, year, number] = /^(\d{4})-w(\d{1,2})$/i.exec(raw.trim()) ?? [];
  const week = year && number ? parseIsoWeekSlug(`${year}-w${number.padStart(2, "0")}`) : null;
  return week ? formatIsoWeekSlug(week) : null;
};

/** Which tool answers a resource, and with what; a refusal for a URI this server does not serve. */
const toolForUri = (uri: string): { tool: string; args: Record<string, string> } => {
  if (uri === STATE_URI) return { tool: "get_state", args: {} };
  if (uri === WEEKLY_BRIEF_URI) return { tool: "get_brief", args: { cadence: "weekly" } };
  if (uri.startsWith(WEEK_URI_PREFIX)) {
    const week = weekSlugFromUri(uri);
    if (!week) throw new McpItemRequestError(`${JSON.stringify(uri)} does not name a week; use a slug like 2026-w41.`);
    /* Checked here, so only a week that was never published is the caller's mistake; anything
       get_brief throws after this is a fault and propagates as one. */
    if (!findPublishedBrief(week)) {
      throw new McpItemRequestError(`No brief was published for ${week}. Published weeks: ${getPublishedBriefs().map((brief) => brief.slug).join(", ")}.`);
    }
    return { tool: "get_brief", args: { week } };
  }
  throw new McpItemRequestError(`Unknown resource ${JSON.stringify(uri)}. Served: ${STATE_URI}, ${WEEKLY_BRIEF_URI}, ${WEEK_URI_TEMPLATE}.`);
};

export const readWhetherResource = async (uri: string, transport: AgentToolTransport) => {
  const target = toolForUri(uri);
  const result = await runAgentTool(target.tool, target.args, transport);
  return { contents: [{ uri, mimeType: JSON_MIME, text: asJson(result) }] };
};

type PromptArgument = { name: string; description: string; required: boolean };

type WhetherPrompt = {
  name: string;
  title: string;
  description: string;
  arguments: readonly PromptArgument[];
  build: (args: Record<string, string>, transport: AgentToolTransport) => Promise<string>;
};

/* The words every prompt ends on, from the use limits get_state carries: an answer quotes the
   reading's date and links its page, and is checked by a person when the data is not current. */
const ANSWER_RULES =
  "Quote the reading's date and link the page the answer came from. " +
  "If automation.ready is false, say the reading is not current and do not present the call as this week's. " +
  "The call is the same for every company: apply it to the company's own runway and stage where they are given, and do not assume a team, a board or an approver the user has not mentioned.";

const block = (label: string, value: unknown) => `${label}:\n${asJson(value)}`;

/* A tool's refusal is an answer a prompt can carry; anything else is a fault and propagates. */
const runOrRefusal = async (tool: string, args: Record<string, unknown>, transport: AgentToolTransport) => {
  try {
    return await runAgentTool(tool, args, transport);
  } catch (error) {
    if (error instanceof AgentInputError) return { refused: error.message };
    throw error;
  }
};

/* A prompt argument is free text. A runway the test cannot read is said to the model, not dropped:
   a verdict graded on conditions alone must not read as one that weighed the company's runway. */
const readRunway = (value: string | undefined): { months?: number; note?: string } => {
  if (value === undefined || value.trim() === "") return {};
  const parsed = Number(value.replace(/months?/i, "").replace(/[,\s]/g, ""));
  if (Number.isFinite(parsed) && parsed >= 0) return { months: parsed };
  return { note: `The runway given (${JSON.stringify(value)}) is not a number of months, so the test did not use it; say so.` };
};

/* The answer-question prompt's body: `asked` is shown to the model, `query` is what get_answer
   matches (the user's words, or an answer page's slug for a one-tap prompt). */
const buildAnswerPrompt = async (asked: string, query: string, transport: AgentToolTransport) => {
  const answer = await runOrRefusal("get_answer", { question: query }, transport);
  return [
    `Answer this question from Whether's guidance: ${asked}`,
    "Open with the answer's leadAnswer, the line its page opens on, then the rules in force that bear on it. " +
      "If the answer was refused, say Whether has no answer for this question and pass on where the refusal points, rather than stretching another answer to fit.",
    ANSWER_RULES,
    block("Answer (get_answer)", answer),
  ].join("\n\n");
};

/* Each slug is an answer page in content/answers/pages.json; the test holds every one to a match. */
const ONE_TAP_QUESTIONS = [
  { name: "should-we-hire", title: "Should we hire right now?", question: "Should we hire right now, or hold?", slug: "should-we-freeze-or-selectively-hire" },
  { name: "should-we-raise", title: "Should we raise now?", question: "Should we raise now, or wait?", slug: "should-startups-raise-capital-now" },
  { name: "should-we-cut-burn", title: "Should we cut burn?", question: "Should we cut burn now?", slug: "when-should-startups-cut-burn" },
] as const;

const PROMPTS: readonly WhetherPrompt[] = [
  {
    name: "check-plan",
    title: "Check a plan against this week's call",
    description: "Grades a planned decision (a hire, a cloud commitment, a lease, a raise) against this week's conditions, with its pause and restart lines.",
    arguments: [
      { name: "plan", description: "The plan in plain English, e.g. 'hire two engineers in Q1'.", required: true },
      { name: "runway_months", description: "Months of runway, if known.", required: false },
    ],
    build: async ({ plan, runway_months }, transport) => {
      const runway = readRunway(runway_months);
      const [state, test] = await Promise.all([
        runAgentTool("get_state", {}, transport),
        runOrRefusal("stress_test_plan", { planText: plan, ...(runway.months === undefined ? {} : { runwayMonths: runway.months }) }, transport),
      ]);
      return [
        `Does this plan hold up under this week's conditions? Plan: ${plan}`,
        ...(runway.note ? [runway.note] : []),
        "Lead with the verdict, then the line that would pause it and the line that would let it go ahead. " +
          "Name the fragile assumptions the test found. If the verdict is null, say the test has no rules for this kind of decision and point to the answer it names.",
        ANSWER_RULES,
        block("Stress test (stress_test_plan)", test),
        block("This week's state (get_state)", state),
      ].join("\n\n");
    },
  },
  {
    name: "answer-question",
    title: "Answer an operating question",
    description: "Answers a hiring, fundraising, burn or pricing question with this week's standing and the rules in force.",
    arguments: [{ name: "question", description: "The question as asked, e.g. 'should we raise now or wait?'.", required: true }],
    build: async ({ question }, transport) => buildAnswerPrompt(question ?? "", question ?? "", transport),
  },
  /* One tap each: the three questions founders ask most, with no argument to type, so a client
     can show them as buttons. Each passes its answer page's slug, so get_answer matches it exactly
     and the prompt carries the same answer as that page. */
  ...ONE_TAP_QUESTIONS.map(({ name, title, question, slug }) => ({
    name,
    title,
    description: `${question} This week's answer, its standing and the rules in force, with no question to type.`,
    arguments: [],
    build: (_args: Record<string, string>, transport: AgentToolTransport) => buildAnswerPrompt(question, slug, transport),
  })),
  {
    name: "share-this-week",
    title: "Write this week's call to share",
    description: "A short paste-ready note: the call, the line that would change it, and the date, for a channel, a doc or your own notes.",
    arguments: [],
    build: async (_args, transport) => {
      const [state, standup] = await Promise.all([
        runAgentTool("get_state", {}, transport),
        runAgentTool("get_standup_line", {}, transport),
      ]);
      return [
        "Write this week's Whether call as a note of at most four lines that someone can paste as is: " +
          "the conditions and the call, what changed since the earlier reading, the line that would change the call, and the reading's date with a link.",
        "Use the state's own words for the conditions and the guidance; do not add advice it does not give.",
        ANSWER_RULES,
        block("Standup line (get_standup_line)", standup),
        block("This week's state (get_state)", state),
      ].join("\n\n");
    },
  },
  {
    name: "what-changed",
    title: "What changed since a week",
    description:
      "Whether the call changed since a week you name, or over the last eight weeks: each area that crossed a line, the call now, and the week to pass next time. Suits a weekly digest.",
    arguments: [
      { name: "since", description: "A published week, e.g. '2026-w41'. Leave it out for the last eight weeks.", required: false },
    ],
    build: async ({ since }, transport) => {
      const week = since?.trim();
      const [changes, state] = await Promise.all([
        runOrRefusal("get_changes_since", week ? { since: week } : {}, transport),
        runAgentTool("get_state", {}, transport),
      ]);
      return [
        week ? `Has Whether's call changed since ${week}?` : "How has Whether's call changed over the last eight published weeks?",
        "Lead with whether the call changed, in the changes' own summary, then each week and area that crossed a pause or restart line, then the call now. " +
          "If this week's brief is overdue or an earlier week was corrected, say so. End with the week to pass as since next time (nextSince). " +
          "If the week given was refused, say it is not a week Whether can read and give the form it asks for.",
        ANSWER_RULES,
        block("Changes (get_changes_since)", changes),
        block("This week's state (get_state)", state),
      ].join("\n\n");
    },
  },
];

export const listWhetherPrompts = () => ({
  prompts: PROMPTS.map(({ name, title, description, arguments: args }) => ({ name, title, description, arguments: [...args] })),
});

export const getWhetherPrompt = async (name: string, args: Record<string, string> | undefined, transport: AgentToolTransport) => {
  const prompt = PROMPTS.find((candidate) => candidate.name === name);
  if (!prompt) {
    throw new McpItemRequestError(`Unknown prompt ${JSON.stringify(name)}. Available: ${PROMPTS.map((candidate) => candidate.name).join(", ")}.`);
  }
  const given = args ?? {};
  const missing = prompt.arguments.filter((arg) => arg.required && !given[arg.name]?.trim()).map((arg) => arg.name);
  if (missing.length > 0) {
    throw new McpItemRequestError(`Prompt ${name} needs ${missing.join(" and ")}.`);
  }
  const text = await prompt.build(given, transport);
  return {
    description: prompt.description,
    messages: [{ role: "user" as const, content: { type: "text" as const, text } }],
  };
};
