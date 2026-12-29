import type { Route } from "./routeType";

/*
 * The site in four groups, each with a hub, and the pages each group owns.
 *
 * Until 2026-10-08 the header drew six "loop" tabs — Brief, Plan, Evidence,
 * Resolve, Trust, History — and a nine-item More menu. Evidence had three names
 * (the tab, `/signals`, and "Why did the guidance change?"), Plan and Resolve
 * both answered "what do I do about one decision", the track record sat on four
 * pages under three tabs, and Guides and About were reachable only from a
 * dropdown or another page. The four groups are the four questions a reader
 * brings: what is true this week, what do I decide, how has it held up, and
 * where is the longer answer.
 *
 * One name per URL. A group's hub page carries the group's label, so the header
 * tab, the group's first sub-tab, the breadcrumb and the footer heading all say
 * the same word for the same address.
 *
 * Three of the four are in the header since 2026-11-25 (`inHeader`). Guides left it:
 * its answers, role and company pages bring readers in from search, and the weekly
 * habit — this week, the plan, the record — does not pass through them. It keeps its
 * hub, its sub-tabs and its breadcrumbs, and is reached from the footer, the phone's
 * Menu sheet, the palette and search.
 */

export type NavigationGroupKey = "this-week" | "decide" | "record" | "guides";

type NavigationPageKey =
  | "weekly-brief"
  | "signals"
  | "planning"
  | "runway"
  | "history"
  | "concepts"
  | "guides"
  | "roles"
  | "companies";

export type NavigationPage = {
  key: NavigationPageKey;
  group: NavigationGroupKey;
  href: Route;
  /** The page's one name: its sub-tab, breadcrumb, palette entry and footer link. */
  label: string;
  description: string;
  /**
   * `tab`: one of the group's sub-tabs. `secondary`: in the group (it lights the
   * group's header tab and starts its breadcrumb with the group) but listed after
   * the tabs, in lighter type — a page worth keeping that is off the core promise.
   */
  placement: "tab" | "secondary";
};

type NavigationLink = { href: Route; label: string };

export type NavigationGroup = {
  key: NavigationGroupKey;
  /** The hub. The page at this address carries the group's label. */
  href: Route;
  label: string;
  description: string;
  /** One-key jump. Named in the header tab's title and in the palette; bound in KeyboardShortcuts. */
  shortcut: string;
  /**
   * A tab in the desktop header and the phone's bottom bar. Every group, in the header
   * or not, has a footer column, a block in the phone's Menu sheet and palette entries.
   */
  inHeader: boolean;
  /**
   * Route families the group owns beyond its pages, prefix-matched: the frozen
   * weeks under History, the answer and guide pages under Guides. They light the
   * group's tab and start their breadcrumb with it, and are not sub-tabs.
   */
  memberPrefixes: readonly Route[];
  /** Sections of another group's page that this group's sub-tab row also reaches. */
  crossLinks: readonly NavigationLink[];
  /** In-page sections of a one-page group, for its footer column. */
  footerLinks: readonly NavigationLink[];
};

export const navigationGroupByKey: Record<NavigationGroupKey, NavigationGroup> = {
  "this-week": {
    key: "this-week",
    href: "/",
    label: "This week",
    description: "This week's guidance, the evidence behind it and its sources.",
    shortcut: "w",
    inHeader: true,
    /* /trust/inputs, every input's newest figure: a page under the sources, not a tab. */
    memberPrefixes: ["/trust/inputs"],
    crossLinks: [],
    footerLinks: [],
  },
  decide: {
    key: "decide",
    href: "/operate",
    /* "Plan", what a reader calls it (2026-10-28). It was "Decide" from 2026-10-08, a verb
       with no object; before that "Plan" over an h1 that said "Planning". The h1 follows
       this label, so the page has one name again. */
    label: "Plan",
    description: "Turn this week's guidance into decisions on hiring, roadmap, fundraising, spending and new bets.",
    shortcut: "p",
    inHeader: true,
    memberPrefixes: [],
    crossLinks: [],
    footerLinks: [],
  },
  record: {
    key: "record",
    href: "/history",
    /* "History", the word in its own URL and the one a reader uses (2026-10-28); "Record"
       was the archive's name for itself. */
    label: "History",
    description: "Our guidance for every past month and week, checked against what happened next.",
    shortcut: "h",
    inHeader: true,
    memberPrefixes: ["/brief"],
    /* The sources and the score derivation stay on /signals, where they judge this
       week's reading; the record reaches them rather than holding a second copy. */
    crossLinks: [
      { href: "/signals#source-board", label: "Is the data current?" },
      { href: "/signals#formula-reference", label: "How are the scores worked out?" },
    ],
    /* One page since 2026-11-25, when the calibration study became a section of it, so
       its footer column names two of its sections rather than standing empty. */
    footerLinks: [
      { href: "/history#published-briefs", label: "Published briefs" },
      { href: "/history#confidence-record", label: "When it's close, do conditions change?" },
    ],
  },
  guides: {
    key: "guides",
    href: "/resources",
    label: "Guides",
    description: "Answers and guides for each decision area, and the frameworks behind them.",
    shortcut: "g",
    inHeader: false,
    /* /resolve/<slug> (help by role and situation) and /toolkits/<slug> are the
       "Worksheets" at the foot of Guides; /answers/<slug> are its answers. /roles and
       /companies are the group's own pages since 2026-11-06, so their pages under them
       belong to the group through those. */
    memberPrefixes: ["/answers", "/resources", "/resolve", "/toolkits"],
    crossLinks: [],
    footerLinks: [
      /* The one answer with a link on every page (2026-12-29). Bing held the pages this footer
         names and had never held this one, nine months after it was published. */
      { href: "/answers/should-startups-raise-capital-now", label: "Raise now or wait?" },
      { href: "/resources#answers", label: "Answers by decision area" },
      { href: "/resources#more-tools", label: "Worksheets" },
    ],
  },
};

/** The four groups in order: the footer's columns, the Menu sheet's blocks, the palette. */
export const navigationGroups: readonly NavigationGroup[] = (["this-week", "decide", "record", "guides"] as const).map(
  (key) => navigationGroupByKey[key],
);

/** The groups the desktop header and the phone's bottom bar draw as tabs. */
export const headerNavigationGroups: readonly NavigationGroup[] = navigationGroups.filter((group) => group.inHeader);

/*
 * Every grouped page, hub first within its group, groups in nav order. The
 * sub-tab rows, the footer columns, the mobile sheet and the palette read this
 * array; do not maintain a parallel ordering elsewhere.
 */
export const navigationPages: readonly NavigationPage[] = [
  {
    key: "weekly-brief",
    group: "this-week",
    href: "/",
    label: "This week",
    description: "This week's guidance, with a brief you can share.",
    placement: "tab",
  },
  {
    key: "signals",
    group: "this-week",
    href: "/signals",
    /* The question after the guidance itself. "Why it changed" and "Can I trust this?" were two
       pages until 2026-12-23, and both explained the two scores. */
    label: "Why this guidance?",
    description: "What changed, how the scores are worked out, how current the data is and what would make us wrong.",
    placement: "tab",
  },
  {
    key: "planning",
    group: "decide",
    href: "/operate",
    label: "Plan",
    description: "This week's rule for each area, a way to check one decision, and rules for your own plan.",
    placement: "tab",
  },
  {
    key: "runway",
    group: "decide",
    href: "/operate/financial",
    label: "Runway planner",
    description: "Enter your cash, burn and revenue to get your runway, a date to start raising by and a memo.",
    placement: "tab",
  },
  {
    key: "history",
    group: "record",
    href: "/history",
    label: "History",
    description: "Funding pressure and risk appetite for every month since 1990, and every brief we've published.",
    placement: "tab",
  },
  {
    key: "guides",
    group: "guides",
    href: "/resources",
    label: "Guides",
    description: "Short answers and longer guides for each decision area, and the frameworks behind them.",
    placement: "tab",
  },
  {
    key: "roles",
    group: "guides",
    href: "/roles",
    label: "Roles",
    description: "What you can ask for in your role this week, and what to ask leadership, at any tech company.",
    placement: "secondary",
  },
  {
    key: "companies",
    group: "guides",
    href: "/companies",
    label: "Companies",
    description: "The latest filings from 50 public tech companies, next to this week's conditions.",
    placement: "secondary",
  },
  /* Guides rather than History since 2026-11-25: a study of what investors and essayists
     advised, read against the record, not the product's own past calls. History keeps
     the record and the calibration study that grades it; the advice study is a longer
     answer, which is what Guides holds. */
  {
    key: "concepts",
    group: "guides",
    href: "/research/advice-vs-market",
    label: "Advice vs. market",
    description: "407 investor posts and 35 essays, compared with market conditions since 2012.",
    placement: "secondary",
  },
];

/** A group's pages in nav order, hub first. */
export const pagesInGroup = (group: NavigationGroupKey): NavigationPage[] =>
  navigationPages.filter((page) => page.group === group);

/** Page label by exact path: the breadcrumb's names. */
export const navigationLabelByPath = navigationPages.reduce<Record<string, string>>((acc, page) => {
  acc[page.href] = page.label;
  return acc;
}, {});

/**
 * Utility links: the product outside the four groups. Single source for the
 * header's utility row, the footer, the mobile sheet and the palette.
 *
 * "Single source" is load-bearing: the footer used to hand-list its own copy of
 * this row, and the copies drifted, so a page in here was missing from the
 * footer and reachable only from a header dropdown. Render this array; do not
 * restate it.
 *
 * `header`: the width from which the header draws it as a text link (every
 * one is in the mobile sheet and the footer). About sits directly in the
 * header's utility row. Share and embed (`/share`) is reached from the single
 * Share button in the masthead (via `ShareRail`), the footer, the mobile sheet
 * and the palette — avoiding two side-by-side Share doors in the header.
 * API & MCP is reached from `/share`; Search is the ⌘K control.
 */
export const utilityLinks = [
  {
    // Carries the embed builder and the citation too: every
    // way the guidance leaves the site starts here. Reached from the single
    // Share control in the header (via ShareRail), the footer, the mobile sheet
    // and the command palette — avoiding two side-by-side Share doors in the header.
    href: "/share",
    label: "Share and embed",
    description: "Copy, cite or embed this week's guidance, or pull it through the API, MCP or RSS",
    header: null,
  },
  {
    href: "/api-docs",
    label: "API & MCP",
    description: "MCP server, REST endpoints, CLI, widget",
    header: null,
  },
  {
    href: "/about",
    label: "About",
    description: "Who writes Whether and how it works",
    header: "md",
  },
  /* Reached from the footer, the phone's More sheet and the palette, not the
     header: it sits beside About wherever About leads. Until 2026-10-23 no page,
     nav or palette linked it at all — only the sitemap named it — so a reader
     who wanted to reach the editor (the corrections policy points at one) had
     to guess the address. */
  {
    href: "/contact",
    label: "Contact",
    description: "Reach the editor for corrections, questions, or coverage requests",
    header: null,
  },
  {
    href: "/search",
    label: "Search",
    description: "Find a decision, signal, or past guidance",
    header: null,
  },
] as const satisfies ReadonlyArray<{ href: Route; label: string; description: string; header: "md" | "lg" | null }>;

export const headerUtilityLinks = utilityLinks.flatMap((link) => (link.header ? [{ ...link, header: link.header }] : []));

/**
 * Route families that are neither a grouped page nor a utility link: the
 * programmatic corpus and the citable archive. They name the route
 * in the header's sublabel.
 *
 * They were a private fallback list inside `globalHeader.ts`, which is how the
 * header came to read "Whether · Page" on `/brief/<week>` — the most linkable
 * URL on the site — until someone noticed. Prefix-matched, longest first.
 */
export const contentSections = [
  { prefix: "/answers", label: "Answer" },
  { prefix: "/brief", label: "Published brief" },
  { prefix: "/privacy", label: "Privacy" },
  { prefix: "/acceptable-use-policy", label: "Acceptable Use" },
  { prefix: "/terms-of-service", label: "Terms" },
] as const;
