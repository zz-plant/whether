# Email (`lib/email/`)

What subscribers get, and how they join and leave. A mistake here reaches real inboxes and can't be taken back.

- **Start in** `sendWeeklyBrief.ts` for the Monday email, `subscriptionFlow.ts` for sign-up and confirmation, `subscriberStore.ts` for what is stored.
- **One frame.** Every email goes through `renderEmailShell` in `emailShell.ts`, which adds the disclaimer and the unsubscribe link. Don't write a second shell, and escape text with its `escapeHtml`.
- **One brief.** The words come from the `BriefDocument` (`lib/report/brief/briefDocument.ts`), the same one Slack and `/share` use. Reword it there, then run `bun run pins`.
- **Links come from `resolveEmailBaseUrl`**, so a preview's mail points at the preview.
- **Opening a link changes nothing.** Mail filters open every link, so confirming and leaving each need the button on `actionPage.ts`.
- **A send happens once.** Use `fanOut` with `onceFor` or `sentMarkers` (`lib/delivery/`), and check the reading with `assessSnapshotReadiness` first: a saved copy is never sent as this week's call.
- **Store the address and what it asked for, nothing else.** A new field on a subscriber needs a line on `/privacy`.
- **Test** with a fake adapter: `tests/lib/email/emailShell.test.ts`, `tests/lib/email/quietWeekEmail.test.ts`, `tests/app/api/emailUnsubscribeRoute.test.ts`. `bun run email:test` sends real mail; run it only when asked.
