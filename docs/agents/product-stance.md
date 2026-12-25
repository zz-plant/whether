# Product stance

What the site is for, and how to choose when a request leaves room. Read this before changing what a reader sees: a page, a sentence, an export or an answer. Moved from the root guide on 2026-12-24, word for word.

Whether is weekly operating guidance for startup leaders: public macro signals turned into an action, a pause line and a resume line for each operating area. The product's job is not to explain macroeconomics. It helps an operator answer, fast: what changed this week, what to tighten or loosen, what to revisit, what artifact to share in a meeting or Slack.

Optimize for **decision transmission** (scan the brief, decide, share the artifact in under a minute), not UI ornament or framework sprawl.

## The loop to protect

**signals → posture → decision → artifact.** Prefer work that improves weekly ritual use, decision clarity, bounded operating rules, screenshot/shareability, and citation/readiness — over nav neatness, taxonomy purity, route churn, surface proliferation, or speculative platform breadth. Do not add new product surfaces lightly; do not create parallel systems when an existing surface can carry the behavior.

Good work makes the brief faster to understand, the decision delta more explicit, generic advice bounded, output easier to copy/cite/screenshot, or trust more compact — reusing existing flows and primitives. Weak work adds explanation without actionability, a new page where `/` would carry it, new language systems for existing concepts, or platform breadth before depth.

## What it should feel like

Whether should feel like a weekly operating brief, a pacing authority, a meeting shorthand, a Slack screenshot product, a citeable decision artifact — not a macro blog, framework museum, or sprawling reporting platform. These are internal framings, not copy: outward surfaces use the one category line in `lib/seo.ts` (*weekly operating guidance for startup leaders*); see `docs/editorial-guardrails.md`.

Three framings govern applying the guidance to one company:

- **Shared evidence, company-specific action**: every company reads the same signals and lines; what it does depends on its own cash, stage and runway. Prefer calibration to the reader's numbers over one identical action pushed to every reader.
- **A policy agreed in advance**: lines set ahead of time, so changing course is a line being crossed, not a meeting.
- **Agnostic to company size**: the guidance names the decision, not the org chart. It cannot tell a founder working alone from a company with a board and a finance lead, so it never presumes a second signer, an approval chain or a team. Where a role does exist, an opt-in tool serves it (the board slide, the investor update, the portfolio note) and may name it. `tests/repoRules/sizeAgnosticGuidance.test.ts` renders the guidance and holds it to this.

## Operational definitions

- **Decision transmission**: scan the brief, choose a posture/action, share a meeting-ready artifact in under 60 seconds.
- **Bounded decision**: a clear action, threshold/trigger, and reversal condition.
- **Trust should be compact**: provenance/confidence/freshness/fallback in-line or one click away; no long method exposition on primary screens.
- **New-system overhead**: maintenance cost across code paths, mental model, docs/testing.
- **Thin SEO page**: a page missing current posture, immediate implication, a citeable summary, or a link back to the weekly brief.
- **Decision vocabulary is a single source**: regime names, the call, forecast and slot labels each have one vocabulary (`docs/editorial-guardrails.md` → Decision vocabulary). Do not mint synonyms on new surfaces.

## Hard product rules

1. **Delta first.** Lead with what changed, what it changes in decisions, what to revisit, what would flip the call — not with explanation.
2. **Bounded decisions beat generic guidance.** Action, threshold, reversal condition — over "be cautious."
3. **Artifact quality matters.** If a user cannot quickly copy, paste, screenshot or cite the output, the feature is incomplete.
4. **Trust should be compact.** Provenance, confidence, freshness and fallback indicators reduce re-litigation; do not bury primary screens in method.
5. **Reuse before adding.** Before a new route, model or export layer, check whether `/`, `lib/report/homeBrief/homeBriefModel.ts`, `lib/report/data/reportData.ts`, `lib/report/decisions/decisionKnobs.ts`, `lib/playbook.ts`, or existing export builders can carry it.

## Ambiguous changes, choose in order

1. improves the one-screen weekly brief 2. sharpens bounded decisions 3. improves exports/citation/shareability 4. improves trust/resilience without sprawl 5. lowest new-system overhead. Internal elegance without operator value goes last.

## By work type

- **Homepage / brief**: 10-second readability, 30-second decisiveness, visible decision delta, explicit revisit logic, screenshot-safe compression.
- **Answer / SEO surfaces**: direct question match, current posture, immediate implication, citeable summary, strong link back to the brief. Never ship a thin SEO page (see definitions).
- **Playbooks**: bounded rules, thresholds, stop/pause triggers, reversal conditions, role clarity.
- **Trust / data plumbing**: clear degraded-state behavior, consistent labels, explicit fallback markers, stable provenance, non-fatal failures.
- **UI work**: follow `docs/agents/ui-ux-standards.md` and the `whether-ui-standards` / `whether-ui-loop` skills — measure with `bun run ui:iterate` (both themes) rather than editing CSS blind.

## Implementation targets

- **Core brief**: `app/page.tsx` (the route; its sections are mapped in `app/components/home/AGENTS.md`), `app/components/DecisionHero.tsx`, `app/components/CadenceCallCard.tsx`, `lib/report/homeBrief/homeBriefModel.ts`, `lib/report/data/reportData.ts`, `lib/report/decisions/decisionKnobs.ts`
- **Playbooks / bounded rules**: `lib/playbook.ts`, `lib/report/decisions/operatingCalls.ts`, `lib/thresholds.ts`, `lib/regimeEngine.ts`
- **Export / transmission**: `lib/report/brief/briefDocument.ts` (the one document every export renders), `app/operate/components/`, `lib/export*`, trust helpers in `lib/report/data/`
- **Agent interface** (`/llms.txt`, `/api/agent`, MCP tools): `lib/agentState.ts`, `lib/seo/llmsTxt.ts`, `lib/mcp/`, `lib/agent/tools.ts` — the router lists answer pages from the same data the routes serve, so it cannot drift
- **Trust / continuity**: `lib/report/data/trustStatus.ts`, `lib/report/wording/reportFormatting.ts`, `lib/timeMachine/*`, snapshot/fallback paths

Only add a new module if the existing structure clearly cannot support the change.

## Non-goals

Renaming routes for style; inventing posture taxonomies; adding datasets before improving compression/actionability; platform breadth ahead of the brief; verbose methodology copy on primary screens; speculative personalization.
