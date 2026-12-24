# Alerts (`lib/alert/`)

What goes out between Mondays: conditions changing, a line being crossed, a large move in a rate, and the month-end note.

- **Deciding and sending are separate files.** `alertEvaluator.ts`, `flashMoves.ts` and `planLines.ts` decide from numbers alone. `alertDelivery.ts` emails, `checkRegimeChange.ts` posts to Slack and Teams, `monthEndPulse.ts` sends once a month.
- **Quiet means silent.** Nothing goes out because a day passed. If nothing changed, send nothing.
- **Judge the reading first** with `assessReadingReadiness`. During an outage the site serves a saved copy, and a saved copy must not set off an alert.
- **Once per event.** Every alert has a delivery key. A second run on the same day sends nothing.
- **Consent lives on the subscriber** (`alerts`, `alertRoles` and plan lines in `lib/email/subscriberStore.ts`), against a confirmed address.
- **Templates** are in `alertTemplates.ts` and use the shared shell. The words for lines and scores come from `lib/report/`.
- **Test** with `tests/lib/alert/alertDelivery.test.ts`, `tests/lib/alert/alertRouting.test.ts`, `tests/lib/alert/alertFallbackReadiness.test.ts`. A new kind of alert needs three cases: it fires, it stays quiet, and it doesn't fire twice.
