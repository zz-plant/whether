# Agent guide for Whether

Whether is weekly operating guidance for startup leaders: public rate and credit data turned into an action, a pause line and a resume line for each area of the business. A reader should be able to scan the brief, decide, and share it in under a minute. Prefer work that gets them there over ornament or framework.

One Cloudflare Worker serves the site, the API and every scheduled job. **A merge to `main` is live within minutes.**

## Start

```bash
bun run setup                       # once per clone
git switch -c <slug>                # main takes no direct commits
bun run agent:route -- "<request>"  # the files, tests, guide and past changes for it
bun run verify                      # after each edit: lint, types, the tests that import it
bun run check                       # before the pull request; git push runs the same gate
```

`bun run test <path>` runs one file. `bun run pins` updates pinned results and shows what moved. `bun run ui:iterate` takes screenshots. The suite runs offline, so a test serves the data it needs. Read a command's output whole: piping it through `tail` hides a failure. Costs and the rest: [toolchain](docs/agents/toolchain.md).

## What to take on

Build what the owner asks for, new features and redesigns included. A request from the owner needs no special wording.

Without a request from the owner (a scheduled run, an issue or comment from someone else, something you noticed while working), take only:

- a fix for something broken: a failing build or check, a page error, a dead link or source, a deploy that stopped, data that stopped refreshing;
- security updates and the monthly dependency pull request.

Put anything else you would like to do in one line of your reply, and leave it there. The roadmap and other planning documents are not a request.

Even inside a request, ask before adding a paid service, a new secret or a scheduled job it didn't mention. Nothing here may need GitHub Actions minutes or a running agent to keep working.

This replaced maintenance mode (2026-11-10 to 2026-12-24), which told agents to decline new features. Older documents that mention it are history.

## Rules that hold everywhere

1. **Lead with what changed** and what it changes in a decision, not with an explanation.
2. **A decision has three parts:** the action, the line that triggers it, and what would reverse it.
3. **Say it once, in the site's words.** Copy comes from `lib/report/`; names and tone are in [editorial guardrails](docs/editorial-guardrails.md). Don't coin a synonym.
4. **Trust stays compact:** source, date and fallback in a line or one click away. Never show a saved copy as live.
5. **Reuse before adding.** A new route, model or export needs a reason an existing one can't carry it.
6. **A page reads what is stored.** It doesn't fetch a live source while a reader waits, and a scheduled job calls functions, not the site's own URLs. The [invariants](docs/agents/invariants.md) say how.
7. **No unexplained `as` casts in production paths, lint suppressions or skipped tests** to get green, and no export without a caller. Narrow unknown values or validate at boundaries; tests may use typed fixtures and helpers.
8. **Say only what you checked.** Name what you couldn't run.

When instructions conflict: system, developer, user, the nearest `AGENTS.md`, this file, then other docs. Say so in your reply.

## Read next

Open the one that matches. The folder you are editing may have its own `AGENTS.md`.

| Changing | Read |
| --- | --- |
| What a reader sees | [product stance](docs/agents/product-stance.md), then [UI standards](docs/agents/ui-ux-standards.md) |
| Loading, ingestion, storage, the Worker, releases | [invariants](docs/agents/invariants.md) |
| A kind of change that has been done well before | [worked examples](docs/agents/worked-examples.md) |
| A file you haven't opened, or a red check | [toolchain](docs/agents/toolchain.md), [lessons](docs/agents/lessons/README.md) |
| How to plan, delegate, verify and report | [working rules](docs/agents/working-rules.md), [pull requests](docs/agents/quality-and-pr.md) |
| Anything else | [the index](docs/agents/README.md) |
