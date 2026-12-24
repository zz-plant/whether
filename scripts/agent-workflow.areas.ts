/**
 * The areas of the site and the repo a request can be about, in the words a request uses.
 *
 * `TASK_PROFILES` (agent-workflow.config.ts) sorts a task by the kind of work it is: a bug, a
 * docs change, a visual pass. That left most plainly worded requests ("Give founders one date to
 * start raising by") with "General engineering" and the whole of `app/`, `lib/` and `tests/` to
 * search. An area says where the work is: its first files, the tests that hold it, and the
 * profile to use when the words name no kind of work.
 *
 * A keyword is a phrase and matches when every word in it appears in the task, after plural and
 * -ed/-ing endings are dropped. Use words that mean this area and no other: "brief" alone says
 * nothing here. `tests/scripts/agentRouting.test.ts` holds this list to real commit subjects and to
 * files that exist.
 */
export type TaskArea = {
  id: string;
  label: string;
  keywords: string[];
  /** First files or folders to open, most telling first. */
  targets: string[];
  /** The tests that hold the area. */
  tests: string[];
  /** The `TASK_PROFILES` id to use when the task's words name no kind of work. */
  profile: string;
};

export const TASK_AREAS: TaskArea[] = [
  {
    id: "home",
    label: "Home page",
    keywords: ["home", "homepage", "home page", "hero", "sky", "weather map", "area card", "score ladder", "map"],
    targets: ["app/page.tsx", "app/components/home/", "app/homePageModel.ts", "app/components/DecisionHero.tsx", "lib/report/homeBrief/homeBriefModel.ts"],
    tests: ["tests/lib/report/homeBrief/homeBriefModel.test.ts", "tests/app/components/home/homeLoadBudget.test.tsx"],
    profile: "product-ui",
  },
  {
    id: "plan",
    label: "Plan and runway planner",
    keywords: ["runway", "planner", "cash", "burn", "raise", "raising", "fundraise", "payback", "plan link", "shared plan", "founder date", "operate", "own figures"],
    targets: ["app/operate/components/", "app/operate/planningPageModel.ts", "lib/report/company/runwayPlanner.ts", "lib/operatorProfile.ts"],
    tests: ["tests/lib/report/company/runwayPlanner.test.ts", "tests/app/operate/planningCliPage.test.tsx"],
    profile: "product-ui",
  },
  {
    id: "decision-check",
    label: "Check a decision",
    keywords: ["decision box", "check decision", "typed decision", "check plan", "send plan", "decision test", "decision shield"],
    targets: ["lib/decisionShield.ts", "lib/planCommitment.ts", "lib/planTerms.ts", "app/components/home/"],
    tests: ["tests/lib/decisionShield.test.ts"],
    profile: "playbook-decision",
  },
  {
    id: "history",
    label: "History and the record",
    keywords: ["history", "track record", "month-end", "past decision", "calibration", "been right", "record band", "backtest", "study", "time machine"],
    targets: ["app/history/", "app/components/history/", "lib/report/history/trackRecord.ts", "lib/timeMachine/"],
    tests: ["tests/app/brief/publishedBriefPageOrder.test.tsx", "tests/lib/report/history/trackRecord.test.ts"],
    profile: "product-ui",
  },
  {
    id: "signals",
    label: "Signals and sources",
    keywords: ["signal", "why this guidance", "source", "out of date", "gauge", "long short rate", "trust", "provenance", "input"],
    targets: ["app/signals/", "app/signals/components/", "lib/report/data/sourceHealth.ts", "lib/report/data/trustStatus.ts"],
    tests: ["tests/app/signals/signalReadingPanelCopy.test.tsx", "tests/lib/report/data/trustStatusFailureModes.test.ts"],
    profile: "data-trust",
  },
  {
    id: "share",
    label: "Share and exports",
    keywords: ["share", "copy button", "copy image", "board memo", "board slide", "investor update", "portfolio note", "vendor term", "team note", "export", "slide", "embed", "deck"],
    targets: ["app/share/", "lib/export/", "lib/report/brief/briefDocument.ts"],
    tests: ["tests/lib/export/briefFormatsPinned.test.ts", "tests/lib/report/brief/briefDocument.test.ts"],
    profile: "product-ui",
  },
  {
    id: "briefs",
    label: "Published briefs",
    keywords: ["published brief", "published week", "each brief", "weekly brief", "brief cover", "brief freeze", "brief archive", "freeze week"],
    targets: ["app/brief/[week]/", "lib/report/brief/publishedBriefs.ts", "scripts/freezeWeeklyBrief.ts"],
    tests: ["tests/lib/report/brief/publishedBriefs.test.ts"],
    profile: "product-ui",
  },
  {
    id: "alerts",
    label: "Email, alerts, Slack, Teams and calendar",
    keywords: ["email", "alert", "slack", "teams", "subscribe", "subscriber", "sign up", "signup", "unsubscribe", "calendar", "meeting", "invite", "agenda", "webhook"],
    targets: ["lib/email/", "lib/alert/", "lib/slack/", "lib/delivery/", "lib/export/calendarFeed.ts"],
    tests: ["tests/lib/email/emailShell.test.ts", "tests/lib/alert/alertDelivery.test.ts"],
    profile: "data-trust",
  },
  {
    id: "companies",
    label: "Company and role pages",
    keywords: ["company", "role", "ticker", "filing", "sector"],
    targets: ["app/companies/", "app/roles/", "lib/report/company/companySituation.ts", "lib/report/company/companyRoles.ts", "lib/companies/"],
    tests: ["tests/app/companyPages.test.tsx", "tests/app/rolePages.test.tsx"],
    profile: "product-ui",
  },
  {
    id: "answers",
    label: "Answer pages, guides and worksheets",
    keywords: ["answer page", "answers", "guide", "resource", "worksheet", "article"],
    targets: ["app/answers/", "app/resources/", "app/guides/", "content/"],
    tests: ["tests/app/answers/answerPageReaderCopy.test.tsx", "tests/lib/seo/answerIndexationPolicy.test.ts"],
    profile: "product-ui",
  },
  {
    id: "agents",
    label: "API, MCP and agent tools",
    keywords: ["agent tool", "mcp", "api", "caller", "openapi", "llms.txt", "cli", "ai agent", "manifest"],
    targets: ["lib/agent/tools.ts", "lib/agentState.ts", "lib/mcp/", "app/api/"],
    tests: ["tests/lib/agentInterface.test.ts", "tests/lib/agent/agentDiscoveryParity.test.ts"],
    profile: "skill-mcp",
  },
  {
    id: "search-engines",
    label: "Search engines and link previews",
    keywords: ["seo", "google", "sitemap", "indexation", "metadata", "structured data", "og image", "link preview", "canonical"],
    targets: ["lib/seo/", "lib/seo.ts", "app/sitemap.ts"],
    tests: ["tests/lib/seo/answerIndexationPolicy.test.ts"],
    profile: "product-ui",
  },
  {
    id: "shell",
    label: "Header, footer, navigation and search",
    keywords: ["header", "footer", "navigation", "nav", "menu", "command palette", "search page", "shortcut"],
    targets: ["lib/navigation/informationArchitecture.ts", "app/components/globalHeader.tsx", "app/components/Shell.tsx", "app/search/"],
    tests: ["tests/lib/navigation/navigationInformationArchitecture.test.ts"],
    profile: "product-ui",
  },
  {
    id: "look",
    label: "Shared pieces and styling",
    keywords: ["button", "icon", "color", "colour", "font", "type", "spacing", "fold", "table", "tab", "theme", "dark mode", "stylesheet", "css", "bee", "mascot"],
    targets: ["packages/ui/src/", "app/styles/", "app/components/ui/", "docs/design/shared-pieces.md"],
    tests: ["tests/repoRules/uiPrimitiveRatchet.test.ts"],
    profile: "visual-iteration",
  },
  {
    id: "charts",
    label: "Charts and figures",
    keywords: ["chart", "draw", "bar", "axis", "plot", "graph", "figure"],
    targets: ["app/components/charts/", "docs/agents/ui-ux-standards.md"],
    tests: [],
    profile: "visual-iteration",
  },
  {
    id: "wording",
    label: "Wording",
    keywords: ["wording", "reword", "rewrite", "copywriting", "sentence", "say", "name", "rename", "machine-sounding", "vocabulary", "line across site"],
    targets: ["docs/editorial-guardrails.md", "lib/report/wording/reportCopy.ts", "tests/fixtures/copyTics.ts"],
    tests: ["tests/repoRules/readerVocabulary.test.tsx", "tests/repoRules/readerClauseShapes.test.tsx"],
    profile: "product-ui",
  },
  {
    id: "legal",
    label: "Privacy and terms pages",
    keywords: ["privacy", "terms of service", "acceptable use"],
    targets: ["app/privacy/page.tsx", "app/terms-of-service/page.tsx"],
    tests: [],
    profile: "product-ui",
  },
  {
    id: "engine",
    label: "Scoring engine and rules",
    keywords: ["engine", "scoring", "score", "threshold", "pause line", "restart line", "condition", "regime"],
    targets: ["lib/regimeEngine.ts", "lib/regimeEngineScoring.ts", "lib/thresholds.ts", "lib/playbook.ts"],
    tests: ["tests/lib/regimeEngine.test.ts", "tests/lib/playbook.test.ts"],
    profile: "playbook-decision",
  },
  {
    id: "data",
    label: "Data feeds and the report read",
    keywords: ["fred", "treasury", "data feed", "ingest", "ingestion", "read path", "report read", "latency", "fallback", "circuit breaker", "snapshot", "cache", "health"],
    targets: ["lib/report/data/reportData.ts", "lib/ingestion/", "lib/marketData/", "lib/fred.ts", "lib/runtime/", "app/api/health/route.ts"],
    tests: ["tests/repoRules/architectureInvariants.test.ts", "tests/app/api/apiHealthRoute.test.ts"],
    profile: "data-trust",
  },
  {
    id: "platform",
    label: "Worker, scheduled runs, builds and releases",
    keywords: ["release", "deploy", "build", "cron", "scheduled run", "backup", "back up", "worker", "preview", "upkeep", "cloudflare", "kv", "merge", "routine", "safari", "saved data"],
    targets: ["worker/index.ts", "lib/delivery/", "scripts/cloudflare-run.ts", "cloudflare.config.ts", "upkeep/"],
    tests: ["tests/scripts/cloudflareDeployContracts.test.ts", "tests/worker/cronSchedule.test.ts"],
    profile: "data-trust",
  },
  {
    id: "checks",
    label: "Tests, checks and gates",
    keywords: ["test", "lint", "gate", "pre-push", "typecheck", "check script", "duplicate", "same thing"],
    targets: ["scripts/check-tasks.ts", "scripts/run-tests.ts", "tests/"],
    tests: ["tests/scripts/deployGateTestScope.test.ts", "tests/scripts/validationScripts.test.ts"],
    profile: "docs-workflow",
  },
];
