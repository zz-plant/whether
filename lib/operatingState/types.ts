import type { MacroSeriesReading, TreasuryData } from "../types";
import type { RegimeAssessment } from "../regimeEngine";
import type { WeeklyCallContract } from "../report/brief/weeklyCallContract";
import type { RegimeMachineSnapshot } from "../regimeStateMachine";
import type { PostureTransitionEvent } from "../storage/postureTransitionEventRepository";
import type { ShadowRampRecord } from "../research/shadowRamps";

export type OperatingSnapshot = {
  id: string;
  /*
   * 2 since 2026-09-16: `diagnostics` renamed its two threshold-distance fields
   * from `tightnessDelta`/`riskAppetiteDelta`, which three artifacts had read as
   * a week-over-week move and published as "vs last week". A stored snapshot of
   * the old shape fails the guard and reads as absent, which the cron refills on
   * its next run — this is derived data, so discarding it costs one refresh.
   */
  schemaVersion: 2;
  epoch: string;
  /**
   * The calibration that scored `assessment` (`ENGINE_VERSION`). Set from
   * 2026-10-09; a snapshot without it was scored by an earlier engine, whose
   * published scores counted every market input (`scoringBasisForEngine`).
   * Snapshots are kept per engine (the input hash includes the version), so an
   * earlier engine's stays readable under its own key.
   */
  engineVersion?: string;
  recordDate: string;
  inputHash: string;
  sourceSnapshotIds: string[];
  treasury: TreasuryData;
  macroSeries: MacroSeriesReading[];
  assessment: RegimeAssessment;
  weeklyCall: WeeklyCallContract;
  machineState: RegimeMachineSnapshot;
  provenance: {
    sourceLabel: string;
    sourceUrl: string;
    recordDateLabel: string;
    timestampLabel: string;
    ageLabel: string;
    statusLabel: string;
    isLive: boolean;
  };
  freshness: {
    treasuryAgeHours: number;
    macroAgeHours: number;
    status: "fresh" | "stale" | "fallback";
  };
  /**
   * The registered candidate rate ramps, scored beside this reading by the weekly
   * pipeline (docs/research/premise-test-preregistration.md §10). Research only:
   * the assessment and weekly call above are built before it and never read it.
   * Absent on snapshots built off the pipeline (an export's cold read) and on
   * those stored before 2026-10-09.
   */
  shadowRamps?: ShadowRampRecord;
};

export type RefreshOperatingStateOptions = {
  fetcher?: typeof fetch;
  forceIngest?: boolean;
  now?: Date;
};

export type RefreshOperatingStateResult =
  | {
      ok: true;
      snapshot: OperatingSnapshot;
      weeklyCall: WeeklyCallContract;
      /** The read this one replaced, for anything judged on consecutive reads. Null on a cold store. */
      previousSnapshot: OperatingSnapshot | null;
      transition: PostureTransitionEvent | null;
      durationMs: number;
    }
  | {
      ok: false;
      error: string;
      durationMs: number;
    };
