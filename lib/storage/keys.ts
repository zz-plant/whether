/**
 * Centralized Client Storage Keys
 * Single source of truth for localStorage and sessionStorage keys.
 *
 * Every entry here has a reader and a writer. The registry used to list five
 * keys nothing touched — including `whether_stage`, while the code that
 * actually persisted stage wrote a cookie under a different name — which is
 * how a "single source of truth" stops being one. `displayMode` went the same
 * way on 2026-09-07: it had both, and no stylesheet that read what they wrote.
 */
import { OPERATOR_PROFILE_STORAGE_KEY } from "../operatorProfile";

export const STORAGE_KEYS = {
  theme: "whether-theme",
  homeOrientationDismissed: "whether.home.orientation.dismissed",
  reviewedRecordDates: "whether_reviewed",
  operatorProfile: OPERATOR_PROFILE_STORAGE_KEY,
  operatorWorkflowLastPath: "whether.operatorWorkflow.lastPath",
  /** The call this browser last saw — written on every visit, read on the next. */
  lastSeenCall: "whether.lastSeenCall",
  /** Set from `/privacy` section 5; `lib/telemetry/sendTelemetry.ts` sends nothing while it holds "1". */
  measurementOff: "whether.measurement.off",
  /** Session storage: the page template this tab landed on and whether it has gone on since (`lib/landingTelemetry.ts`). */
  landing: "whether.landing",
  /** Session storage: how many times this tab has reloaded itself for a missing script, and when (`lib/runtime/missingScript.ts`). */
  scriptReloads: "whether.scriptReloads",
  /** Decisions the reader watches (`lib/report/decisions/localTrackedDecisions.ts`). */
  trackedDecisions: "whether.trackedDecisions.v1",
  /** The reader's own pause and restart lines, not yet sent, and what they changed (`thresholdsPanel.tsx`). */
  thresholdDraft: "whether.thresholdDraft",
  thresholdAudit: "whether.thresholdAudit",
  /** Recent grounded questions, kept in this browser only. */
  askRecent: "whether.ask.recent",
  /** Device-local answer feedback, kept in this browser only. */
  agentFeedback: "whether:agent-feedback",
} as const;
