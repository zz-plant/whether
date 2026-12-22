import type { RegimeAssessment } from "../../../lib/regimeEngine";
import { createBrowserSource } from "../browserSource";

type LastReadSnapshot = {
  recordDate: string;
  assessment: RegimeAssessment;
  readAt: string;
};

const LAST_READ_SNAPSHOT_STORAGE_KEY = "whether.lastReadSnapshot";

export const hasAssessmentChanged = (
  previous: LastReadSnapshot,
  current: RegimeAssessment,
  recordDate: string
) =>
  previous.recordDate !== recordDate ||
  previous.assessment.regime !== current.regime ||
  previous.assessment.scores.tightness !== current.scores.tightness ||
  previous.assessment.scores.riskAppetite !== current.scores.riskAppetite ||
  previous.assessment.scores.baseRate !== current.scores.baseRate ||
  previous.assessment.scores.curveSlope !== current.scores.curveSlope;

const readStoredSnapshot = () => {
  try {
    const stored = window.localStorage.getItem(LAST_READ_SNAPSHOT_STORAGE_KEY);
    if (!stored) {
      return null;
    }
    const parsed = JSON.parse(stored) as LastReadSnapshot;
    return parsed?.recordDate && parsed?.assessment?.regime ? parsed : null;
  } catch {
    return null;
  }
};

const writeStoredSnapshot = ({
  assessment,
  recordDate,
}: {
  assessment: RegimeAssessment;
  recordDate: string;
}) => {
  try {
    window.localStorage.setItem(
      LAST_READ_SNAPSHOT_STORAGE_KEY,
      JSON.stringify({
        recordDate,
        assessment,
        readAt: new Date().toISOString(),
      } satisfies LastReadSnapshot),
    );
  } catch {
    // Ignore storage errors to keep console clean.
  }
};

/*
 * The read and the write are the same slot, and the read has to win.
 *
 * The strip's whole subject is what changed since the last visit, and this
 * visit overwrites that record. Both sides live here rather than in the
 * component so the ordering is a property of the module that owns the slot:
 * `rememberReadSnapshot` takes the source's snapshot before writing, and the
 * source caches it, so "what this browser last saw" cannot become "what it is
 * seeing now" through some later re-read.
 */
export const lastReadSnapshotSource = createBrowserSource<LastReadSnapshot | null>({
  read: readStoredSnapshot,
  serverValue: null,
});

export const rememberReadSnapshot = (visit: { assessment: RegimeAssessment; recordDate: string }) => {
  lastReadSnapshotSource.getSnapshot();
  writeStoredSnapshot(visit);
};
