# API routes (`app/api/`)

A route reads the request, calls `lib/`, and answers. Logic that needs a test of its own belongs in `lib/`.

- **This week's reading** comes from `loadReportRouteContext` (`lib/api/reportRoute.ts`), which shares the home page's cache. Don't assemble a report in a route.
- **A body** is read with `readJsonObject` (`lib/api/jsonBody.ts`). Bad input is a 400 that names the field and what would be accepted, never a 500.
- **A route that ingests, sends or changes stored data** calls `requireCronAuth` first and returns what it returns. A Slack callback uses `requireSlackSignature`.
- **An open route that writes or costs money** calls `checkRateLimit` and answers `rateLimitedResponse`.
- **Say when it is old.** Include the record date and `degraded`, and don't return a saved copy as live.
- **The Worker's scheduled jobs don't call these routes.** Both call the same function in `lib/`.
- **A new public route** also goes in `docs/developer/api-reference.md`, and in `lib/agent/openApi.ts` if agents should find it. `lib/seo/robotsTxt.ts` decides whether crawlers may.
- **Test** by calling the handler and reading its answer, as `tests/app/feedRoute.test.ts` and `tests/app/api/apiJsonBody.test.ts` do.
