import { ageRunwayBand, describeRunwayBandAge } from "../report/company/operatorRunway";
import { createCloudflareEmailAdapter, emailDeliveryOutcome, getActiveSubscriptions, recordRefusedRecipient } from "./emailDelivery";
import { emailTextFooter, escapeHtml, renderEmailShell, unsubscribeHeaders } from "./emailShell";
import { resolveEmailBaseUrl } from "./publicBaseUrl";
import type { OperatingSnapshot } from "../operatingState/types";
import { joinSentences } from "../report/wording/reportFormatting";
import { weeklyCallChangeLines, type WeeklyCallContract } from "../report/brief/weeklyCallContract";
import { assessSnapshotReadiness, resolveOperatingSnapshot } from "../operatingState/resolveSnapshot";
import { DECISION_CONTRACT_LABELS } from "../report/wording/reportCopy";
import { asClause, formatWeekAnswer } from "../report/brief/briefArtifact";
import { getRegimePublicLabel, getRegimeWeatherRationale } from "../regimePresentation";
import { BEE_EMAIL_SIZE, beeMascotImagePath } from "../image/beeMascot";
import { describeDocumentNextChange } from "../export/exportTerms";
import { weeklyHeadline } from "../report/data/reportEvidence";
import { regimeSignalLabel, signalReadingMeaning } from "../report/wording/signalTranslations";
import { fanOut } from "../delivery/fanOut";
import { onceFor, weeklyPeriodKey } from "../delivery/onceFor";
import type { BriefDocument } from "../report/brief/briefArtifact";
import { briefSourceFromSnapshot, buildBriefDocument } from "../report/brief/briefDocument";
import { applyStageToWeeklyCall } from "../report/brief/weeklyCallContract";
import { describePlanLineStates, planRunwayAgesFrom } from "../alert/planLines";
import { briefIsQuietWeek, briefWeekChangeLine, EXPORT_SECTION_HEADINGS } from "../export/briefBuilders";
import { operatingLeverToDecisionArea } from "../report/decisions/businessAreaMap";
import { decisionAreaOrder } from "../report/decisions/boundedDecisionRules";
import { OG_CONDITION_INK, OG_LINE_CROSSED, OG_PANEL, OG_RULE, OG_TEXT, OG_TEXT_MUTED, OG_TEXT_SECONDARY } from "../image/ogTheme";

/**
 * How far a reading sits from the line that would change the call, and which
 * side of it.
 *
 * The label above this number said "vs last week", which it never was, and the
 * fix for that made it "vs the regime line" — true, and still not the language
 * of the person reading it in an inbox. "The regime line" is the engine's name
 * for a threshold, and a bare "+9.0" leaves a reader to work out on their own
 * which direction is the bad one. Same number, said the way a recipient would
 * say it, with the side folded into the model rather than re-derived in the
 * renderer by checking whether the string starts with a plus.
 */
const distanceFromLine = (
  vsThreshold: number | null | undefined,
  worseSide: "above" | "below",
): { label: string; worse: boolean } | null => {
  if (typeof vsThreshold !== "number" || !Number.isFinite(vsThreshold)) return null;

  const points = Math.round(Math.abs(vsThreshold) * 10) / 10;
  if (points === 0) return { label: "right where conditions can change", worse: true };

  const side = vsThreshold > 0 ? "above" : "below";
  /* A score one point off its line read "1 points above the line…". */
  const unit = points === 1 ? "point" : "points";
  return { label: `${points} ${unit} ${side} where conditions can change`, worse: side === worseSide };
};

/**
 * The numbers the call was scored on, as one row.
 *
 * This is the highest-fanout artifact the product sends and it used to carry
 * no number at all — four sentences and a link. The scores, where they sit
 * against the regime line, and the confidence label are what a reader forwards.
 *
 * The second number is a distance from the threshold, and this said "vs last
 * week" under it for as long as it has carried numbers. It never was a weekly
 * move: two identical weeks reported the same non-zero figure, because the
 * figure is how far the score sits above or below the line. The snapshot this
 * reads has no previous week in it, so the honest fix is the label — the
 * published archive, which does have one, now carries the real move instead.
 */
/* Exactly the fields the readings row reads: the brief document's readings and
   its published confidence, resolved once for every format. A full
   `BriefDocument` is assignable, and a test can build these without asserting
   its way past the fields it does not touch. */
type WeeklyEmailReadingSource = {
  readings: Pick<BriefDocument["readings"], "scores" | "vsThreshold"> & {
    thresholds: Pick<BriefDocument["readings"]["thresholds"], "tightnessRegime" | "riskAppetiteRegime">;
  } & Partial<Pick<BriefDocument["readings"], "baseRateUsed" | "curveSlope">>;
  conditions: Pick<BriefDocument["conditions"], "regime">;
  confidence: BriefDocument["confidence"];
};

export const buildWeeklyEmailReadings = (document: WeeklyEmailReadingSource | undefined) => {
  if (!document) return [];
  const { scores, vsThreshold } = document.readings;
  /* Each score carries what it means, because the inbox has no page beside it
     to say which end of the scale is bad. */
  return [
    {
      label: regimeSignalLabel.tightness,
      value: `${scores.tightness}/100`,
      score: scores.tightness,
      threshold: document.readings.thresholds.tightnessRegime ?? null,
      meaning: signalReadingMeaning("tightness", scores.tightness),
      /* Above the line is the tighter regime, so above is the worse side here. */
      distance: distanceFromLine(vsThreshold.tightness, "above"),
    },
    {
      label: regimeSignalLabel.riskAppetite,
      value: `${scores.riskAppetite}/100`,
      score: scores.riskAppetite,
      threshold: document.readings.thresholds.riskAppetiteRegime ?? null,
      meaning: signalReadingMeaning("riskAppetite", scores.riskAppetite),
      /* The risk line is a floor: below it is risk-off. */
      distance: distanceFromLine(vsThreshold.riskAppetite, "below"),
    },
    {
      ...describeDocumentNextChange(document),
      score: null,
      threshold: null,
      meaning: null,
      distance: null,
    },
  ];
};

/** One line per reading, as the plain-text email renders it. Exported so a test reads the line rather than the fields behind it. */
export const readingsText = (readings: ReturnType<typeof buildWeeklyEmailReadings>) =>
  readings.map(
    (reading) =>
      `${reading.label}: ${reading.value}${reading.meaning ? `, ${reading.meaning}` : ""}${reading.distance ? ` (${reading.distance.label})` : ""}`,
  );

const readingsHtml = (readings: ReturnType<typeof buildWeeklyEmailReadings>) =>
  readings.length === 0
    ? ""
    : [
        `<table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;"><tr>`,
        ...readings.map((reading) => {
          /* Toward a line is the crossed state's red, away from it the clear ink. */
          const deltaColor = reading.distance ? (reading.distance.worse ? OG_LINE_CROSSED : OG_TEXT) : OG_TEXT_MUTED;
          return [
            `<td style="padding:12px 16px;border:1px solid ${OG_RULE};border-radius:8px;background:${OG_PANEL};vertical-align:top;">`,
            `<p style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.1em;color:${OG_TEXT_MUTED};margin:0 0 4px;">${reading.label}</p>`,
            `<p style="font-size:1.25rem;font-weight:600;margin:0;color:${OG_TEXT};font-variant-numeric:tabular-nums;">${reading.value}</p>`,
            reading.score !== null
              ? `<div style="margin:6px 0 0;height:6px;background:${OG_RULE};border-radius:3px;overflow:hidden;"><div style="width:${reading.score}%;height:6px;background:${OG_TEXT};border-radius:3px;"></div></div>` +
                (reading.threshold !== null ? `<p style="font-size:0.7rem;margin:4px 0 0;color:${OG_TEXT_MUTED};">line at ${reading.threshold}</p>` : "")
              : "",
            reading.meaning ? `<p style="font-size:0.8rem;margin:4px 0 0;color:${OG_TEXT_SECONDARY};">${reading.meaning}</p>` : "",
            reading.distance ? `<p style="font-size:0.8rem;margin:4px 0 0;color:${deltaColor};">${reading.distance.label}</p>` : "",
            `</td>`,
          ].join("");
        }),
        `</tr></table>`,
      ].join("");

type SendWeeklyBriefResult = {
  ok: boolean;
  sent: number;
  errors: number;
  total: number;
  /** "stub" means the EMAIL binding is missing and nothing was delivered. */
  deliveryMode: "live" | "stub";
  error?: string;
  message?: string;
  /** Subscribers who already had this week's brief and were not sent it again. Absent when none. */
  skipped?: number;
  /** Recipients Cloudflare refused as suppressed. Not errors; the record is told (`recordRefusedRecipient`). Absent when none. */
  refusedRecipients?: number;
};

/**
 * Send the weekly brief to all active subscribers. Shared by the cron trigger
 * (direct call from worker/index.ts) and the POST /api/email/send-weekly route,
 * projecting the authoritative OperatingSnapshot. Slack delivery is its own cron
 * step — lib/slack/deliverSlackBrief.
 */
export const sendWeeklyBrief = async (options?: {
  snapshot?: OperatingSnapshot;
  weeklyCall?: WeeklyCallContract;
  now?: Date;
  /** Send to subscribers who already had this week's brief. The manual route's explicit opt-in; the cron never passes it. */
  force?: boolean;
  /**
   * The origin this send's links carry. A request-triggered run passes the host
   * it arrived on, so a preview's subscribers get a preview link they can use;
   * the cron passes nothing and gets the production origin.
   */
  baseUrl?: string;
}): Promise<SendWeeklyBriefResult> => {
  const now = options?.now ?? new Date();
  const baseUrl = options?.baseUrl ?? resolveEmailBaseUrl();
  const subscriptions = await getActiveSubscriptions();
  const adapter = createCloudflareEmailAdapter();
  const deliveryMode = adapter.mode ?? "live";
  if (subscriptions.length === 0) {
    return { ok: true, sent: 0, errors: 0, total: 0, deliveryMode, message: "No active subscriptions." };
  }

  /* The cron's snapshot, or the stored one for a manual run; with neither there
     is no guidance to send, and this refuses rather than filling the gap. */
  const reading = await resolveOperatingSnapshot({
    given: { snapshot: options?.snapshot, weeklyCall: options?.weeklyCall },
    onMiss: "refuse",
  });

  const refuse = (reason: string): SendWeeklyBriefResult => ({
    ok: false,
    sent: 0,
    errors: 0,
    total: subscriptions.length,
    deliveryMode,
    error: `refused_unpublishable: ${reason}`,
  });

  if (!reading) {
    return refuse("No operating snapshot is available; there is no guidance to send.");
  }
  const { snapshot, weeklyCall } = reading;

  /*
   * What this send is allowed to claim, given the reading behind it. Until
   * 2026-09-17 this path, the one artifact that leaves the building and cannot
   * be corrected afterwards, filled every gap with a constant and mailed a call
   * nobody computed (the automation-and-deploy-gate lesson). The staleness
   * limit is the archive's, deliberately: a brief mailed as this week's and a
   * week frozen into the archive make the same claim about which week it is.
   * The Slack post asks the same question the same way.
   */
  const readiness = assessSnapshotReadiness(snapshot, now);
  if (!readiness.ok) {
    return refuse(readiness.reason);
  }

  const tally = await fanOut(
    subscriptions,
    async (recipient) => {
      /* A subscriber who told the site their stage gets the rules scaled to it,
         the same ones the homepage prints for them. Everyone else gets the
         published call unchanged. */
      const statedRunway = recipient.runwayBand
        ? { band: recipient.runwayBand, setOn: recipient.runwayBandSetOn }
        : recipient.planRunway && { band: recipient.planRunway.band, setOn: planRunwayAgesFrom(recipient.planRunway) };
      const agedBand = statedRunway && ageRunwayBand(statedRunway.band, statedRunway.setOn, now);
      /* The rules follow the aged band, so the email says it assumed one. Printed only
         where a stage scales the rules to it, and only once it has moved. */
      const runwayAgeLine =
        recipient.stage && statedRunway?.setOn && agedBand && agedBand !== statedRunway.band
          ? describeRunwayBandAge({ chosen: statedRunway.band, setOn: statedRunway.setOn, band: agedBand })
          : null;
      const call = recipient.stage
        ? applyStageToWeeklyCall(weeklyCall, {
            assessment: snapshot.assessment,
            startupVariantMode: recipient.stage,
            runwayBand: agedBand,
          })
        : weeklyCall;

      /* Past the guard, every line below is a reading rather than a stand-in for one,
         from the brief document every other format renders. */
      const document = buildBriefDocument(briefSourceFromSnapshot(snapshot), call);
      const regime = document.conditions.regime;
      const regimeLabel = getRegimePublicLabel(regime);
      const readings = buildWeeklyEmailReadings(document);
      /* What moved since the earlier reading, named by its date, as every paste opens
         "What changed this week". Absent on a week with nothing compared. */
      const weekChange = briefWeekChangeLine(document);
      /* A quiet week's email leaves out the two readings and their basis: the
         week-change line says they held, and the call keeps every slot the Slack post
         prints, "Conditions change if" included. */
      const quiet = briefIsQuietWeek(document);
      /* The week's headline action, the one the homepage h1 and every paste lead with. */
      const headline = weeklyHeadline(document.slots);
      const pauseIf = document.slots.pauseIf;
      const changeLines = weeklyCallChangeLines(document.slots);
       /* Per-area actions, so the email stands on its own: what to do in each
          area this week, not just the overall call. Sorted in the page's area
          order, the same order every paste prints. */
       const areaRows = [...document.areaRows].sort((left, right) =>
         decisionAreaOrder.indexOf(operatingLeverToDecisionArea[left.lever]) -
         decisionAreaOrder.indexOf(operatingLeverToDecisionArea[right.lever]),
       );
      /* The action, and what a hold on fundraising leaves to the reader's cash. */
      const areaSentence = (row: (typeof areaRows)[number]) =>
        row.holdLimit ? joinSentences(row.areaActionNow, row.holdLimit) : row.areaActionNow;
      const recordDate = document.recordDateLabel;
      /* Which inputs set the scores, beside them, and what the inputs left out would
         do where they would move a line (`ScoringBasis`). */
      const basisLine = [document.provenance.scoringBasis.sentence, document.provenance.scoringBasis.warning]
        .filter((part): part is string => Boolean(part))
        .join(" ");
      /* The answer first, in the subject and on the first line (2026-11-18): what to do
         this week, as a person would write it, with the condition word ("This week: hold
         new hires (Freezing)"). A phone shows roughly 40 characters of a subject and a
         desktop around 70; the first clause carries the action. It read "Whether Brief —
         Sunny" on every week that was not Freezing or Cloudy, a label with no answer. */
      const subjectAction = headline.action.split(/,\s|;\s|\s+and\s+/)[0]?.trim() || headline.action;
      const subject = `This week: ${asClause(subjectAction).replace(/[.!?]$/, "")} (${regimeLabel})`;
      /* The same line every paste opens on, dated in words: the action with the week's
         direction, or on a held week the hold's reason after it (`weeklyHeadline`). */
      const answerLine = formatWeekAnswer(headline.composed, recordDate);
      const briefUrl = baseUrl;
      /* The lines above are the published ones. The use the record fits is a plan's
         own lines and an email the day one is crossed, and this is the one page
         every subscriber opens each week. */
      const planLinesUrl = `${baseUrl}/operate#ops-plan-lines`;

      /* The reader's own lines lead, when they set any: the published rules
         below are everyone's, these are the ones they chose. The order is the answer,
         the numbers, the lines it is bounded by, the areas, then the links; the HTML
         below says the same things in the same order. */
      const ownLines = describePlanLineStates(recipient.planLines ?? [], snapshot.assessment.scores);
      const text = [
        answerLine,
        `Conditions: ${document.conditions.line}`,
        ...(ownLines ? [`Your rules: ${ownLines}.`] : []),
        ...(runwayAgeLine ? [runwayAgeLine] : []),
        ...(quiet ? [] : [...readingsText(readings), basisLine]),
        ...(weekChange ? [`${EXPORT_SECTION_HEADINGS.changed}: ${weekChange}`] : []),
        `${DECISION_CONTRACT_LABELS.threshold.pauseIf}: ${pauseIf}`,
        ...changeLines.map(({ label, value }) => `${label}: ${value}`),
        ...(areaRows.length ? [`${EXPORT_SECTION_HEADINGS.areas}:`] : []),
        ...areaRows.map((row) => `• ${row.label}: ${areaSentence(row)}`),
        `Full brief: ${briefUrl}`,
        `Set these rules for your own plan and we'll email you the day an area pauses or restarts: ${planLinesUrl}`,
        `Share or cite this week's brief: ${baseUrl}/share`,
        ...emailTextFooter(recipient.token, baseUrl),
      ].join("\n");

      const sections = [];
      if (runwayAgeLine) {
        sections.push(`<p style="font-size:0.85rem;margin:0 0 12px;color:${OG_TEXT_SECONDARY};">${escapeHtml(runwayAgeLine)}</p>`);
      }
      sections.push(
        `<table role="presentation" style="width:100%;border-collapse:collapse;"><tr>`,
        `<td style="padding:16px;border:1px solid ${OG_RULE};border-radius:8px;background:${OG_PANEL};">`,
        `<p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;color:${OG_TEXT_MUTED};margin:0 0 6px;">Conditions</p>`,
        `<p style="font-size:1.1rem;font-weight:600;margin:0;color:${OG_CONDITION_INK[regime]};">${regimeLabel}</p>`,
        `<p style="font-size:0.85rem;margin:4px 0 0;color:${OG_TEXT_SECONDARY};">${getRegimeWeatherRationale(regime)}</p>`,
        `</td></tr></table>`,
        ...(quiet
          ? []
          : [readingsHtml(readings), `<p style="font-size:0.8rem;margin:8px 0 0;color:${OG_TEXT_MUTED};">${escapeHtml(basisLine)}</p>`]),
        ...(weekChange
          ? [`<p style="font-size:0.9rem;margin:12px 0 0;color:${OG_TEXT_SECONDARY};"><strong style="color:${OG_TEXT};">${EXPORT_SECTION_HEADINGS.changed}:</strong> ${escapeHtml(weekChange)}</p>`]
          : []),
      );
      /* The lines the answer is bounded by, under the labels every screen uses. The
         "Guidance" box that headed them restated the answer the email now opens on. */
      sections.push(
        `<table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;"><tr>`,
        `<td style="padding:16px;border:1px solid ${OG_RULE};border-radius:8px;background:${OG_PANEL};">`,
        `<p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;color:${OG_LINE_CROSSED};margin:0 0 6px;">${DECISION_CONTRACT_LABELS.threshold.pauseIf}</p>`,
        `<p style="font-size:0.9rem;margin:0 0 12px;color:${OG_TEXT_SECONDARY};">${pauseIf}</p>`,
        ...changeLines.flatMap(({ label, value }, index) => [
          `<p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;color:${OG_TEXT};margin:${index === 0 ? "0" : "12px"} 0 6px;">${label}</p>`,
          `<p style="font-size:0.9rem;margin:0;color:${OG_TEXT_SECONDARY};">${value}</p>`,
        ]),
        `</td></tr></table>`,
      );
      if (areaRows.length > 0) {
        sections.push(
          `<table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;"><tr>`,
          `<td style="padding:16px;border:1px solid ${OG_RULE};border-radius:8px;background:${OG_PANEL};">`,
          `<p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;color:${OG_TEXT_MUTED};margin:0 0 8px;">${EXPORT_SECTION_HEADINGS.areas}</p>`,
          ...areaRows.map(
            (row) =>
              `<p style="font-size:0.9rem;margin:0 0 8px;color:${OG_TEXT_SECONDARY};"><strong style="color:${OG_TEXT};">${escapeHtml(row.label)}.</strong> ${escapeHtml(areaSentence(row))}</p>`,
          ),
          `</td></tr></table>`,
        );
      }
      sections.push(
        `<p style="font-size:0.9rem;margin:12px 0 0;color:${OG_TEXT_SECONDARY};">`,
        `<a href="${briefUrl}" style="color:${OG_TEXT};text-decoration:underline;font-weight:600;">Full brief →</a>`,
        ` · `,
        `<a href="${planLinesUrl}" style="color:${OG_TEXT};text-decoration:underline;">Set these rules for your own plan</a> and we'll email you the day an area pauses or restarts`,
        ` · `,
        `<a href="${baseUrl}/share" style="color:${OG_TEXT};text-decoration:underline;">Share or cite this week's brief →</a>`,
        `</p>`,
      );

      const html = renderEmailShell({
        title: "Whether Weekly Brief",
        body: [
          `<p style="font-size:1.1rem;font-weight:600;line-height:1.35;margin:0 0 16px;color:${OG_TEXT};">${escapeHtml(answerLine)}</p>`,
          ...(ownLines
            ? [`<p style="font-size:0.9rem;margin:0 0 12px;color:${OG_TEXT};">Your rules: <span style="color:${OG_TEXT_SECONDARY};">${escapeHtml(ownLines)}.</span></p>`]
            : []),
          ...sections,
        ].join("\n"),
        unsubscribeToken: recipient.token,
        baseUrl,
        /* The bee in this week's pose (lib/image/beeMascot.tsx), from the origin the
           mail was sent from so a preview's mail shows the preview's files. Empty alt:
           the condition is the first thing the body says. */
        headerImage: { src: `${baseUrl}${beeMascotImagePath(regime)}`, alt: "", size: BEE_EMAIL_SIZE },
      });

      const result = await adapter.send({ to: recipient, subject, html, text, headers: unsubscribeHeaders(recipient.token, baseUrl) });
      return emailDeliveryOutcome(result);
    },
    /* Once per subscriber per ISO week, so a manual run after the Monday cron
       does not mail the brief twice, and a run that failed part-way reaches
       only the ones it missed. A stub delivers nothing, so it records nothing.
       A recipient Cloudflare refuses is retired into its record, never counted
       as an error. */
    deliveryMode === "live"
      ? {
          once: {
            markers: onceFor(weeklyPeriodKey("weekly-email", now), { force: options?.force }),
            keyOf: (recipient) => recipient.email,
          },
          retire: recordRefusedRecipient,
        }
      : {},
  );

  const sent = tally.sent;
  const errors = tally.failed;
  const skipped = tally.skipped;
  const refusedRecipients = tally.retired;

  const ok = errors === 0;
  const error = ok
    ? undefined
    : deliveryMode === "stub"
      ? `email_binding_missing: 0/${subscriptions.length} delivered`
      : `${errors}/${subscriptions.length} sends failed`;

  const alreadySent = skipped > 0 && sent === 0 && errors === 0;
  return {
    ok,
    sent,
    errors,
    total: subscriptions.length,
    deliveryMode,
    ...(error ? { error } : {}),
    ...(skipped > 0 ? { skipped } : {}),
    ...(refusedRecipients > 0 ? { refusedRecipients } : {}),
    ...(alreadySent ? { message: "Every subscriber already has this week's brief. Nothing was sent again. Pass force to re-send." } : {}),
  };
};
