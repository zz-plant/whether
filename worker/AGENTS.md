# Worker Entrypoint (`worker/`)

- **DO NOT** self-fetch HTTP routes from cron handlers. Call `executeIngest()`, `sendWeeklyBrief()`, `checkRegimeChange()`, and `runScheduledAlertDelivery()` directly (only `lib/export/briefScreenshot.ts` loads the public homepage via Browser Rendering).
- **DO NOT** memoize KV/DO stores at module scope — always resolve bindings via `selectStoreByBinding` (`lib/runtime/storeSelection.ts`).
- **ALWAYS** keep scheduled work bounded and non-fatal; record cron-step outcomes so `/signals` reflects failures accurately.
- **VERIFY** changes with `bun run test tests/repoRules/architectureInvariants.test.ts` and `bun run verify`.
