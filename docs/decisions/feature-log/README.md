# Feature log (as built)

The dated record behind the product. This is a decision log, not a short current-state
spec: 215 entries, 165 of them under product surfaces. Do not read it end to end. Section 1 is
split by area of the site, so open the file for the surface you are changing, or search every
heading:

```bash
rg -n '^### ' docs/decisions/feature-log/ | rg -i 'share|export'
```

Read the entry you need (usually 20–60 lines). The canonical behavior is the code and its tests;
this log records why it changed and what was ruled out. For the short index by surface, see
[../../feature-specs-current.md](../../feature-specs-current.md).

Code, tests and docs cite section 1 as "01-product-surfaces.md §1.1.88". That file is now an index:
find the number in its table and open the link. It also says where a new entry goes.

## Sections

| Section | File | Lines |
| --- | --- | --- |
| 1) Product surfaces (UI routes): index | [01-product-surfaces.md](01-product-surfaces.md) | 209 |
| 1) Home and the weekly brief | [01-product-surfaces/home-brief.md](01-product-surfaces/home-brief.md) | 768 |
| 1) Plan, runway and company settings | [01-product-surfaces/plan-and-runway.md](01-product-surfaces/plan-and-runway.md) | 568 |
| 1) History, the record and scoring | [01-product-surfaces/history-and-scoring.md](01-product-surfaces/history-and-scoring.md) | 623 |
| 1) Signals, trust, resolve and about | [01-product-surfaces/signals-and-trust.md](01-product-surfaces/signals-and-trust.md) | 286 |
| 1) Share, copy and exports | [01-product-surfaces/share-and-exports.md](01-product-surfaces/share-and-exports.md) | 400 |
| 1) Answers, guides and the reading list | [01-product-surfaces/answers-and-guides.md](01-product-surfaces/answers-and-guides.md) | 180 |
| 1) Company and role pages | [01-product-surfaces/companies-and-roles.md](01-product-surfaces/companies-and-roles.md) | 88 |
| 1) Navigation, header, footer and page frames | [01-product-surfaces/navigation-and-shell.md](01-product-surfaces/navigation-and-shell.md) | 592 |
| 1) Email, Slack, alerts and calendar | [01-product-surfaces/alerts-and-email.md](01-product-surfaces/alerts-and-email.md) | 343 |
| 1) Design system and layout | [01-product-surfaces/design-system.md](01-product-surfaces/design-system.md) | 748 |
| 1) Guidance, pause and restart lines | [01-product-surfaces/guidance-and-lines.md](01-product-surfaces/guidance-and-lines.md) | 604 |
| 1) Wording and names | [01-product-surfaces/wording.md](01-product-surfaces/wording.md) | 291 |
| 1) Agents, APIs and search engines | [01-product-surfaces/agents-and-search.md](01-product-surfaces/agents-and-search.md) | 232 |
| 2) Data sourcing & provenance | [02-data-sourcing-and-provenance.md](02-data-sourcing-and-provenance.md) | 64 |
| 3) Regime engine & scoring | [03-regime-engine-and-scoring.md](03-regime-engine-and-scoring.md) | 59 |
| 4) Decision support tooling | [04-decision-support-tooling.md](04-decision-support-tooling.md) | 207 |
| 5) Playbooks, summaries, and briefings | [05-playbooks-summaries-and-briefings.md](05-playbooks-summaries-and-briefings.md) | 330 |
| 6) APIs (server routes) | [06-apis.md](06-apis.md) | 142 |
| 7) Non-goals (as enforced in UI copy) | [07-non-goals.md](07-non-goals.md) | 5 |
| 8) Demo and interactive features (2026-05-23) | [08-demo-and-interactive-features.md](08-demo-and-interactive-features.md) | 119 |
| 9) Vocabulary and trust-state consolidation (2026-09-02) | [09-vocabulary-and-trust-state.md](09-vocabulary-and-trust-state.md) | 128 |
