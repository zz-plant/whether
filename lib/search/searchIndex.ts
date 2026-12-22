import { failureModeDefinitions, toolkitDefinitions } from "../decisionDomainCatalog";
import { answerPageContent } from "../answerContentSource";
import { isIndexableAnswerSlug } from "../seo/indexationPolicy";

type SearchEntityType = "toolkit" | "failure-mode" | "doc";
export type SearchEntityJob = "check" | "approve" | "resolve" | "risk" | "trust";

type SearchEntity = {
  id: string;
  type: SearchEntityType;
  job: SearchEntityJob;
  routePriority: number;
  title: string;
  href: string;
  summary: string;
  intentLabel: string;
  keywords: string[];
};

const keyDocs: SearchEntity[] = [
  {
    id: "doc-roles",
    type: "doc",
    job: "resolve",
    routePriority: 4,
    title: "What each role can ask for this week",
    href: "/roles",
    summary: "What to ask for this week and what to ask leadership, at any tech company.",
    intentLabel: "Find your role",
    keywords: ["role", "software engineer", "designer", "recruiter", "finance", "support", "security", "all-hands", "leadership questions", "should I ask for a raise", "what should I ask my manager", "is now a good time to ask for headcount"],
  },
  {
    id: "doc-companies",
    type: "doc",
    job: "resolve",
    routePriority: 4,
    title: "What public tech companies have filed",
    href: "/companies",
    summary: "What 50 public companies have filed, beside this week's conditions.",
    intentLabel: "Find a company",
    keywords: ["company", "companies", "role", "product manager", "engineering manager", "filings", "public company", "is my company hiring", "what is my company doing about hiring"],
  },
  {
    id: "doc-signals",
    type: "doc",
    job: "check",
    routePriority: 4,
    title: "Check what changed and why",
    href: "/signals",
    summary: "The evidence and the pause lines behind this week's guidance.",
    intentLabel: "Check what changed",
    keywords: ["signals", "evidence", "thresholds", "regime", "macro", "why did the guidance change", "what changed this week", "why did the conditions change"],
  },
  {
    id: "doc-method",
    type: "doc",
    job: "trust",
    routePriority: 4,
    title: "Can I trust this?",
    href: "/trust",
    summary: "How the scores are built, how often the data refreshes and where it comes from.",
    intentLabel: "Check the sources",
    keywords: ["method", "methodology", "sources", "formulas", "confidence", "how do you calculate this", "where does the data come from", "can I trust this"],
  },
  {
    id: "doc-evidence",
    type: "doc",
    job: "check",
    routePriority: 4,
    title: "Evidence behind this week's guidance",
    href: "/signals",
    summary: "The sources behind the weekly guidance and how reliable each one is.",
    intentLabel: "Check the evidence",
    keywords: ["evidence", "provenance", "sources", "trust"],
  },
  {
    id: "doc-guides",
    type: "doc",
    job: "resolve",
    routePriority: 1,
    title: "Read the guidance for your role or stage",
    href: "/resources#guided-translation",
    summary: "What this week's guidance means for founders, product leads and finance leads, and at each company stage.",
    intentLabel: "Find your role or stage",
    keywords: ["guides", "stakeholder", "stage", "decision translation", "weekly brief"],
  },
  {
    id: "doc-answers",
    type: "doc",
    job: "resolve",
    routePriority: 1,
    title: "Get a direct answer",
    href: "/resources#answers",
    summary: "One question per page, with a short answer you can share.",
    intentLabel: "Get an answer",
    keywords: ["answers", "direct answer", "bounded decisions", "weekly guidance", "shareable", "should I hire", "should I raise", "how much runway"],
  },
  {
    id: "doc-resources",
    type: "doc",
    job: "approve",
    routePriority: 1,
    title: "Share the guidance with your board",
    href: "/share",
    summary: "This week's guidance as text and slides ready for a board update.",
    intentLabel: "Prepare a board update",
    keywords: ["resources", "board", "artifact", "template", "operations", "board deck", "investor update", "slack update"],
  },
  {
    id: "doc-concepts",
    type: "doc",
    job: "risk",
    routePriority: 1,
    title: "Turn a framework into a decision",
    href: "/resources#more-tools",
    summary: "Take a product or operating framework and work out what to decide.",
    intentLabel: "Test a framework",
    keywords: ["frameworks", "regime context", "decision translation"],
  },
  {
    id: "doc-product-writing",
    type: "doc",
    job: "trust",
    routePriority: 1,
    title: "Product writing against the record",
    href: "/research/advice-vs-market",
    summary: "Widely read product management essays, books and investor memos, each shown with the conditions the month it came out.",
    intentLabel: "Read product writing in context",
    keywords: ["concepts", "canon", "essays", "product management", "reading list", "investor memos", "cagan", "torres", "perri", "sequoia"],
  },
  {
    id: "doc-toolkits",
    type: "doc",
    job: "resolve",
    routePriority: 1,
    title: "Browse the toolkits",
    href: "/resources#toolkit-library",
    summary: "Step-by-step toolkits for one decision each: rollback, roadmap, pricing, capacity.",
    intentLabel: "Find a toolkit",
    keywords: ["toolkits", "toolkit library", "shortlist", "rollback", "pmf", "roadmap", "pricing", "capacity"],
  },
  {
    id: "doc-method-formulas",
    type: "doc",
    job: "trust",
    routePriority: 4,
    title: "How the scores are worked out",
    href: "/trust#formula-reference",
    summary: "The formulas behind funding pressure and risk appetite.",
    intentLabel: "See the formulas",
    keywords: ["formulas", "scoring", "thresholds", "regime", "methodology", "trust"],
  },
];

export const buildSearchIndex = (): SearchEntity[] => {
  const answerEntities: SearchEntity[] = answerPageContent
    .filter((page) => isIndexableAnswerSlug(page.slug))
    .map((page) => ({
      id: `answer-${page.slug}`,
      type: "doc",
      job: "resolve",
      routePriority: 2,
      title: page.title,
      href: `/answers/${page.slug}`,
      summary: page.shortAnswer,
      intentLabel: "Apply this answer to your company",
      /* `askedAs` is the page's own list of the ways people put the question,
         so search matches the words a reader speaks, not only the keyword the
         page was named for. */
      keywords: [page.keyword, ...page.askedAs, page.audience, page.contextHeading, page.context, ...page.companyInputs],
    }));
  const toolkitEntities: SearchEntity[] = toolkitDefinitions.map((toolkit) => ({
    id: `toolkit-${toolkit.slug}`,
    type: "toolkit",
    job: "resolve",
    routePriority: 2,
    title: toolkit.title,
    /* The Guides page's own link to a toolkit: /toolkits/<slug> is a redirect to its foot. */
    href: `/resources?toolkitQuery=${toolkit.slug}#toolkit-library`,
    summary: toolkit.decisionThisSession,
    intentLabel: "Use this toolkit",
    keywords: [
      toolkit.whenToUse,
      toolkit.operatingOutcome,
      toolkit.decisionArtifact,
      ...toolkit.instruments,
      ...toolkit.misuseCases,
    ],
  }));

  const failureModeEntities: SearchEntity[] = failureModeDefinitions.map((failureMode) => ({
    id: `failure-mode-${failureMode.slug}`,
    type: "failure-mode",
    job: "risk",
    routePriority: 2,
    title: failureMode.title,
    href: `/trust#revisit-call`,
    summary: failureMode.summary,
    intentLabel: "Check this risk",
    /* The type's own name, so "failure mode" finds these. It used to match by
       accident, through the "Safety Mode" the toolkit copy no longer says. */
    keywords: ["failure mode", failureMode.trigger, ...failureMode.symptoms, ...failureMode.firstMoves],
  }));

  return [...answerEntities, ...toolkitEntities, ...failureModeEntities, ...keyDocs];
};

const normalize = (value: string) => value.trim().toLowerCase();

/**
 * Whether `term` appears in `text` as a word, not as a fragment of one.
 *
 * The scorer used `String.includes`, so "cat" matched "allocate" and "risk"
 * matched "asterisks". Every entity here is prose, and a substring hit inside
 * an unrelated word is noise that outranks nothing but still fills the page.
 * A prefix match is kept deliberately — "hir" should find "hiring" — so the
 * boundary is required only before the term.
 */
const matchesTerm = (text: string, term: string) => {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}`, "i").test(text);
};

/**
 * Entities matching the query, strongest first.
 *
 * `routePriority` used to be added to every entity's score unconditionally, so
 * every score was positive, the `score > 0` filter removed nothing, and a query
 * matching no entity at all came back as the whole index ordered by priority.
 * A search that always "finds" everything cannot report that it found nothing,
 * which is why `/search` could never tell a good query from a typo. Priority is
 * a tie-break among things that matched, so it is applied only after one term
 * hits.
 */
export const searchIndex = (query: string): SearchEntity[] => {
  const normalizedQuery = normalize(query);

  if (!normalizedQuery) {
    return [];
  }

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);

  return buildSearchIndex()
    .map((entity) => {
      const haystack = [entity.title, entity.summary, entity.intentLabel, ...entity.keywords].join(" ");
      const matchScore = terms.reduce((total, term) => {
        if (matchesTerm(entity.title, term)) return total + 3;
        if (matchesTerm(entity.summary, term)) return total + 2;
        if (matchesTerm(haystack, term)) return total + 1;
        return total;
      }, 0);
      return { entity, score: matchScore === 0 ? 0 : matchScore + entity.routePriority };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.entity.title.localeCompare(right.entity.title))
    .map((entry) => entry.entity);
};

/** Human names for the five jobs, for the results page's group headings. */
export const searchJobLabels: Record<SearchEntityJob, string> = {
  check: "Check what changed",
  approve: "Share it with your board",
  resolve: "Answers for your role, company or question",
  risk: "See what could go wrong",
  trust: "Check the sources",
};

export const groupSearchResultsByJob = (results: SearchEntity[]) => {
  const grouped: Record<SearchEntityJob, SearchEntity[]> = {
    check: [],
    approve: [],
    resolve: [],
    risk: [],
    trust: [],
  };

  results.forEach((result) => {
    grouped[result.job].push(result);
  });

  return grouped;
};
