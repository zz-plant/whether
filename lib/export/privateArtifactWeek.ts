/** The public half of the private artifacts (`privateArtifacts.ts`), built on the server so the rules it reads stay out of the browser bundle. */
import { formatThresholdNumber } from "../formatters";
import { decisionAreaLabel, sharedDecisionLines, type DecisionArea } from "../report/decisions/boundedDecisionRules";
import type { BriefDocument } from "../report/brief/briefArtifact";
import type { LineState } from "../report/decisions/operatingCalls";
import { formatSourceFooter } from "./exportTerms";
import type { PrivateArtifactWeek } from "./privateArtifacts";

type AreaRow = {
  area: DecisionArea;
  rule: string;
  pause?: { line: string; state?: LineState | undefined };
  resume?: { line: string };
  holdLimit?: string;
};

export const buildPrivateArtifactWeek = (document: BriefDocument, areaRows: readonly AreaRow[], recordUrl: string): PrivateArtifactWeek => {
  const { tightness, riskAppetite } = document.readings.scores;
  const lines = sharedDecisionLines(document.readings.thresholds);
  return {
    recordDate: document.provenance.recordDate,
    conditions: document.conditions.line,
    call: document.call,
    scores: { fundingPressure: formatThresholdNumber(tightness), riskAppetite: formatThresholdNumber(riskAppetite) },
    areas: areaRows.map(({ area, rule, pause, resume, holdLimit }) => ({
      label: decisionAreaLabel(area),
      onHold: pause?.state === "crossed",
      action: rule,
      pauseIf: pause?.line ?? "no line this week",
      restartWhen: resume?.line ?? "no line this week",
      ...(holdLimit ? { holdLimit } : {}),
    })),
    spendingLines: { pause: lines.tightnessPause, restart: lines.tightnessResume, reading: tightness },
    source: formatSourceFooter(document.provenance),
    permalink: document.provenance.permalink,
    recordUrl,
  };
};
