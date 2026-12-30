/**
 * Alert email templates, in the one shell every Whether email uses
 * (`lib/email/emailShell.ts`). Each template returns { subject, html, text }
 * for use with the email adapter. Links carry the origin the send came from
 * (`lib/email/publicBaseUrl.ts`), defaulting to production for the cron; these
 * wrote the production origin until the shell stopped being a copy.
 */

import { DECISION_CONTRACT_LABELS } from "../report/wording/reportCopy";
import { FLASH_EXPEDITE_LINE, FLASH_GUIDANCE, type FlashMove } from "./flashMoves";
import { sideOfLine, type PublishedLine } from "./alertEvaluator";
import { regimeSignalLabel } from "../report/wording/signalTranslations";
import { emailTextFooter, renderEmailShell } from "../email/emailShell";
import { siteUrl } from "../siteUrl";
import { CLEAR_OF_LINE_POINTS } from "../regimeEngineCore";
import { formatPointsMove, formatScoreValue } from "../formatters";
import { OG_LINE_CROSSED, OG_LINE_CROSSED_BG, OG_LINE_CROSSED_MARK, OG_PANEL, OG_RULE, OG_TEXT, OG_TEXT_MUTED, OG_TEXT_SECONDARY } from "../image/ogTheme";

type EmailContent = {
  subject: string;
  html: string;
  text: string;
};

const sectionBlock = (label: string, value: string, labelColor = OG_TEXT_MUTED, valueColor = OG_TEXT): string =>
  [
    `<table role="presentation" style="width:100%;border-collapse:collapse;">`,
    `<tr>`,
    `<td style="padding:16px;border:1px solid ${OG_RULE};border-radius:8px;background:${OG_PANEL};">`,
    `<p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;color:${labelColor};margin:0 0 6px;">${label}</p>`,
    `<p style="font-size:1.1rem;font-weight:600;margin:0;color:${valueColor};">${value}</p>`,
    `</td></tr></table>`,
  ].join("\n");

const alertBanner = (severity: "warning" | "critical" | "info", message: string): string => {
  /* A warning or a critical alert is a line crossed, so the front red; news that
     is neither is the ink in a plain box. */
  const colors: Record<"warning" | "critical" | "info", { bg: string; border: string; text: string }> = {
    critical: { bg: OG_LINE_CROSSED_BG, border: OG_LINE_CROSSED_MARK, text: OG_LINE_CROSSED },
    warning: { bg: OG_LINE_CROSSED_BG, border: OG_RULE, text: OG_LINE_CROSSED },
    info: { bg: OG_PANEL, border: OG_RULE, text: OG_TEXT_SECONDARY },
  };
  const c = colors[severity];
  return [
    `<table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;">`,
    `<tr>`,
    `<td style="padding:12px 16px;border:1px solid ${c.border};border-radius:8px;background:${c.bg};">`,
    `<p style="font-size:0.85rem;color:${c.text};margin:0;">${message}</p>`,
    `</td></tr></table>`,
  ].join("\n");
};

/**
 * Decision-verdict alert — the analysis's good surface names the decision an
 * alert affects ("RECONSIDER Q4 HIRING") rather than the raw signal move.
 */
export const decisionVerdictEmail = ({
  headline,
  why,
  actionNow,
  reversal,
  unsubscribeToken,
  baseUrl = siteUrl,
}: {
  headline: string;
  why: string;
  actionNow: string;
  reversal: string;
  unsubscribeToken?: string | null;
  /** The origin this mail was sent from; see `lib/email/publicBaseUrl.ts`. */
  baseUrl?: string;
}): EmailContent => {
  const subject = `Whether Alert — ${headline}`;
  const text = [
    `Whether Alert`,
    headline,
    why,
    `${DECISION_CONTRACT_LABELS.action.actionNow}: ${actionNow}`,
    `${DECISION_CONTRACT_LABELS.watch.postureFlips}: ${reversal}`,
    ``,
    `View full brief: ${baseUrl}`,
    ...emailTextFooter(unsubscribeToken, baseUrl),
  ].join("\n");
  const html = renderEmailShell({
    title: "Whether Alert",
    body: [
      alertBanner("critical", `<strong>${headline}</strong>: conditions have changed since the last reading.`),
      `<div style="margin-top:12px;">`,
      sectionBlock("Why", why),
      `</div>`,
      `<div style="margin-top:12px;">`,
      sectionBlock(DECISION_CONTRACT_LABELS.action.actionNow, actionNow),
      `</div>`,
      `<div style="margin-top:12px;">`,
      sectionBlock(DECISION_CONTRACT_LABELS.watch.postureFlips, reversal),
      `</div>`,
    ].join("\n"),
    unsubscribeToken,
    baseUrl,
  });
  return { subject, html, text };
};

/*
 * What the number decides, in the reader's verbs (2026-11-03). The letter said
 * "the pause line is 76" and "It crossed above that line", which named the
 * mechanism twice before saying what it means.
 */
const LINE_MEANING: Record<PublishedLine["kind"], string> = {
  pause: "where areas pause",
  change: "where conditions can change",
  resume: "where paused areas can restart",
};

/**
 * What crossing a line asks of the reader, by the line's kind and the side the
 * score is now on. A pause or restart line matters on the side where it holds;
 * crossing back out of it is said too, because a reader acting on last week's
 * pause needs to know it no longer applies.
 */
const describeLineCrossing = (line: PublishedLine, value: number): string => {
  const side = sideOfLine(line, value);
  if (line.kind === "change") {
    return `Conditions change if it's at least ${CLEAR_OF_LINE_POINTS} points past that line at the next reading. Check this week's guidance before you act on last week's plan.`;
  }
  const nowHolds = side === line.holdsWhen;
  if (line.kind === "pause") {
    return nowHolds
      ? "Areas that pause at this score are now on pause. Check this week's guidance before you act on last week's plan."
      : "That pause no longer applies. You can restart paused work once its area's restart condition is met.";
  }
  return nowHolds
    ? "You can restart work paused here once every restart condition for its area is met."
    : "That restart condition is no longer met. Check this week's guidance before you restart paused work.";
};

/**
 * Threshold crossing alert — a score crossed one of the published lines: the
 * pause and restart lines every area's rule shares, or the line where
 * conditions change.
 */
export const thresholdCrossingEmail = (
  line: PublishedLine,
  value: number,
  unsubscribeToken?: string | null,
  baseUrl: string = siteUrl,
): EmailContent => {
  const metricLabel = regimeSignalLabel[line.metric];
  // Equality switches off a strict pause or restart rule, even though the score is still on the line.
  const atLine = value === line.value;
  const side = value > line.value ? "above" : "below";
  const score = formatScoreValue(value);
  const roundedHidesSide = Math.sign(Number(score) - line.value) !== Math.sign(value - line.value);
  const position = atLine ? "at" : roundedHidesSide ? `just ${side}` : `${score}, ${side}`;
  const movement = atLine ? "reached" : value > line.value ? "rose above" : "fell below";
  const now = atLine ? "" : roundedHidesSide ? ` It's ${position} ${line.value} now.` : ` It's ${score} now.`;
  const reading = `Since the last alert, ${metricLabel.toLowerCase()} ${movement} ${line.value} (${LINE_MEANING[line.kind]}).${now}`;
  const whatToDo = describeLineCrossing(line, value);
  const subject = `Whether Alert — ${metricLabel} ${movement} ${line.value}`;
  const text = [
    `Whether Threshold Alert`,
    reading,
    whatToDo,
    ``,
    `View full brief: ${baseUrl}`,
    ...emailTextFooter(unsubscribeToken, baseUrl),
  ].join("\n");
  const severity = line.kind === "resume" ? "info" : "warning";
  const html = renderEmailShell({
    title: "Whether Threshold Alert",
    body: [
      alertBanner(
        severity,
        `${reading} ${whatToDo}`,
      ),
      `<div style="margin-top:12px;">`,
      sectionBlock(metricLabel, atLine || roundedHidesSide ? `${position} ${line.value}` : `${score} / ${line.value}`, severity === "info" ? OG_TEXT_MUTED : OG_LINE_CROSSED, OG_TEXT),
      `</div>`,
    ].join("\n"),
    unsubscribeToken,
    baseUrl,
  });
  return { subject, html, text };
};

/**
 * Plan-line alert — one of the lines a reader set for their own plan on
 * /operate started to hold. Their area, their line and today's scores; nothing
 * about the published lines, which have their own letter.
 */
export const planLineEmail = (
  { headline, body }: { headline: string; body: string },
  unsubscribeToken?: string | null,
  baseUrl: string = siteUrl,
): EmailContent => {
  const subject = `Whether Alert — ${headline}`;
  const text = [
    `Whether Plan Alert`,
    headline,
    body,
    ``,
    `Review your rules: ${baseUrl}/operate#ops-plan-lines`,
    ...emailTextFooter(unsubscribeToken, baseUrl),
  ].join("\n");
  const html = renderEmailShell({
    title: "Whether Plan Alert",
    body: [
      alertBanner("warning", `<strong>${headline}</strong>`),
      `<div style="margin-top:12px;">`,
      sectionBlock("What you set and where the scores are", body),
      `</div>`,
    ].join("\n"),
    unsubscribeToken,
    baseUrl,
  });
  return { subject, html, text };
};

/**
 * Flash alert — an emergency-sized move in a raw input between two reads,
 * pushed the day it lands. Names the input and the size in the input's own
 * units; the scores may not have crossed anything yet, and the mail says so.
 */
export const flashMoveEmail = (
  move: FlashMove,
  unsubscribeToken?: string | null,
  baseUrl: string = siteUrl,
): EmailContent => {
  const size = formatPointsMove(move.delta);
  const direction = move.delta < 0 ? "fell" : "rose";
  /* The subject line keeps the short name; the body's headline carries the gloss. */
  const shortLabel = move.label.replace(/\s*\(.*\)$/, "").toLowerCase();
  const subject = `Whether Flash — ${shortLabel} ${direction} ${size} since the last reading`;
  const text = [
    `Whether Flash Alert`,
    move.headline,
    FLASH_GUIDANCE,
    FLASH_EXPEDITE_LINE,
    ``,
    `View full brief: ${baseUrl}`,
    ...emailTextFooter(unsubscribeToken, baseUrl),
  ].join("\n");
  const html = renderEmailShell({
    title: "Whether Flash Alert",
    body: [
      alertBanner("critical", `<strong>${move.headline}</strong>`),
      `<div style="margin-top:12px;">`,
      sectionBlock(move.label, `${move.from.toFixed(2)}% → ${move.to.toFixed(2)}% (${direction === "rose" ? "up" : "down"} ${size})`, OG_LINE_CROSSED, OG_TEXT),
      `</div>`,
      `<div style="margin-top:12px;">`,
      sectionBlock(
        "What to do",
        FLASH_GUIDANCE,
      ),
      `</div>`,
      `<div style="margin-top:12px;">`,
      sectionBlock("Kanban teams", FLASH_EXPEDITE_LINE),
      `</div>`,
    ].join("\n"),
    unsubscribeToken,
    baseUrl,
  });
  return { subject, html, text };
};
