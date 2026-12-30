"use client";

import { ArrowRight } from "../../../packages/ui/src/icons";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { buildPlanTestHref } from "../../../lib/navigation/planningNavigation";
import type { RegimeAssessment } from "../../../lib/regimeEngine";
import { decisionAreaLabel } from "../../../lib/report/decisions/boundedDecisionRules";
import type { AreaDecision } from "../../../lib/report/home/areaDecision";
import type { AskedDecision, answerAskedDecision as AnswerAskedDecision } from "../../../lib/report/home/askDecision";
import { HOME_SECTIONS, type AreaStripModel } from "../../../lib/report/home/homeSectionModel";
import { ClipboardActionRow } from "../clipboardActionRow";
import { ActionLink } from "../ui/actionLink";
import { AreaIcon, LineStateIcon } from "../ui/conceptIcons";
import { Fold } from "../ui/fold";
import { getClipboardUiState, useClipboardCopy } from "../useClipboardCopy";
import { useOperatorProfile } from "../useOperatorProfile";
import { useOperatorStage } from "../useOperatorStage";
import { RunwaySizing, WatchDecision } from "./AskDecisionFollowUps";
import { isPlainClick } from "./homeView";

/**
 * The decision box (2026-12-22): type a decision, get this week's rule for it.
 *
 * It is the site's one plan test, on the brief and in the plan page's own step (2026-12-23).
 * The rules load on the first press or focus, not with the page, and run here. Without script
 * the form opens the plan page, which answers the plan in its address on the server.
 */
const EXAMPLES = ["Sign a three-year office lease", "Raise our Series A", "Rewrite the app"];

const loadRules = async () => {
  const [{ answerAskedDecision }, { matchDecisionPage }] = await Promise.all([
    import("../../../lib/report/home/askDecision"),
    import("../../answers/decisionPages"),
  ]);
  return { answerAskedDecision, matchDecisionPage };
};

type Rules = {
  answerAskedDecision: typeof AnswerAskedDecision;
  matchDecisionPage: Parameters<typeof AnswerAskedDecision>[0]["findAnswer"];
};

type AreaAnswer = Pick<AreaDecision, "area" | "answer">;

export function AskDecision({
  assessment,
  areas,
  decisions,
  recordDate,
  place = "brief",
  linked,
}: {
  assessment: RegimeAssessment;
  areas: AreaStripModel["cells"];
  decisions: readonly AreaAnswer[];
  /** The reading a watched decision is checked against. Left out on an archived month, which has no watch. */
  recordDate?: string;
  /** The plan page's step already carries the heading and the line under it. */
  place?: "brief" | "plan";
  /** The plan the address carries, answered on the server, and a second one an old link compared it with. */
  linked?: { text: string; answer: AskedDecision; other?: string };
}) {
  const { id, heading, lead } = HOME_SECTIONS.ask;
  const headingId = `${id}-heading`;
  const noteId = useId();
  const field = useRef<HTMLInputElement>(null);
  const { profile, setProfileField } = useOperatorProfile();
  const { stage } = useOperatorStage();
  const [text, setText] = useState(linked?.text ?? "");
  const [asked, setAsked] = useState(linked?.text ?? null);
  const [rules, setRules] = useState<Rules | null>(null);
  const [failed, setFailed] = useState(false);
  const now = useMemo(() => new Date(), []);

  /* Graded again as the reader's figures change, so the call and the runway sum under it
     come from one reading. A linked plan shows the server's answer until the rules load. */
  const answer = useMemo(() => {
    if (asked === null) return null;
    if (rules) return rules.answerAskedDecision({ text: asked, assessment, profile, stage, findAnswer: rules.matchDecisionPage, now });
    return linked && linked.text === asked ? linked.answer : null;
  }, [asked, rules, assessment, profile, stage, now, linked]);

  const hasLink = linked !== undefined;
  useEffect(() => {
    if (!hasLink) return;
    let mounted = true;
    loadRules().then((loaded) => { if (mounted) setRules(loaded); }, () => {});
    return () => { mounted = false; };
  }, [hasLink]);

  const ask = async (raw: string) => {
    const plan = raw.trim();
    if (!plan) {
      field.current?.focus();
      return;
    }
    try {
      setRules(await loadRules());
      setFailed(false);
      setAsked(plan);
    } catch {
      setAsked(null);
      setFailed(true);
    }
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(text);
  };
  const onExample = (example: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    setText(example);
    void ask(example);
  };
  const examples = linked?.other ? [linked.text, linked.other] : EXAMPLES;

  const box = (
    <>
      <form action="/operate#ops-decision-shield" method="get" className="ask-decision-form" onSubmit={onSubmit}>
        <input
          ref={field}
          name="plan"
          type="text"
          required
          maxLength={400}
          autoComplete="off"
          enterKeyHint="go"
          {...(place === "brief" ? { "aria-labelledby": headingId, "aria-describedby": noteId } : { "aria-label": "The decision to check" })}
          placeholder="Hire two engineers at $180k each"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onFocus={() => void loadRules().catch(() => {})}
        />
        <button type="submit" aria-label="Check this decision"><ArrowRight aria-hidden="true" /></button>
      </form>
      <p className="ask-decision-examples text-fluid-sm text-[var(--app-text-muted)]">
        <span>{linked?.other ? "Both plans in this link:" : "Try:"}</span>
        {examples.map((example) => (
          <a key={example} href={buildPlanTestHref(example)} onClick={onExample(example)} className="weather-hit underline underline-offset-4">{example}</a>
        ))}
      </p>
      <div aria-live="polite" data-ask-answer>
        {asked !== null && answer ? (
          <Answer key={asked} text={asked} answer={answer} areas={areas} decisions={decisions}>
            {answer.kind === "graded" ? <RunwaySizing answer={answer} now={now} profile={profile} setProfileField={setProfileField} /> : null}
            {recordDate && "area" in answer && answer.area && answer.kind !== "cuts" ? (
              <WatchDecision
                key={asked}
                title={asked}
                area={answer.area}
                recordDate={recordDate}
                assessment={assessment}
                profile={profile}
                monthlyCostUsd={answer.kind === "graded" ? answer.monthlyCostUsd : null}
                runwayAfter={answer.kind === "graded" ? answer.runway?.after ?? null : null}
              />
            ) : null}
          </Answer>
        ) : null}
        {failed ? <p className="text-fluid-base">The rules didn’t load. Try again, or <ActionLink href={buildPlanTestHref(text)} variant="inline">open this on the plan page</ActionLink>.</p> : null}
      </div>
    </>
  );

  if (place === "plan") return <div id="decision-shield" className="ask-decision">{box}</div>;
  return (
    <section id={id} data-page-section={id} tabIndex={-1} aria-labelledby={headingId} className="weather-section-stack ask-decision focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400" data-print-hide>
      <div className="space-y-2">
        <h2 id={headingId} className="type-section">{heading}</h2>
        <p className="max-w-[52ch] text-fluid-lg leading-snug text-[var(--app-text-secondary)]" data-section-lead id={noteId}>{lead}</p>
      </div>
      {box}
    </section>
  );
}

type AreaCell = AreaStripModel["cells"][number];

/** The answer as a message: the plan, the call, the area's line, and a link that opens the same check. */
const noteFor = (text: string, answer: Extract<AskedDecision, { kind: "graded" }>, area: AreaCell | undefined) =>
  [
    `${text}: ${answer.call.toLowerCase()}. ${answer.fromFigures ? "That’s against our own cash and runway, which this link leaves out." : answer.why}`,
    area?.line ? `${area.line.label} ${area.line.text}.` : null,
    answer.instead ? `If we go ahead: ${answer.instead}` : null,
    answer.change ? `What would change this: ${answer.change}` : null,
    `https://whether.work${buildPlanTestHref(text)}`,
  ].filter(Boolean).join("\n");

function Answer({
  text,
  answer,
  areas,
  decisions,
  children,
}: {
  text: string;
  answer: AskedDecision;
  areas: AreaStripModel["cells"];
  decisions: readonly AreaAnswer[];
  children: ReactNode;
}) {
  const clipboard = useClipboardCopy({ commitment: "copied_brief" });
  if (answer.kind === "unplaced") {
    return (
      <p className="ask-decision-answer max-w-[60ch] text-fluid-base" data-ask-kind="unplaced">
        The rules don’t cover “{text}”. They cover hiring, the roadmap, fundraising, spending and new bets, so try naming one of those.
      </p>
    );
  }
  if (answer.kind === "cuts") {
    return (
      <p className="ask-decision-answer max-w-[60ch] text-fluid-base" data-ask-kind="cuts">
        The rules limit new commitments, and this one cuts back. Nothing in this week’s guidance holds it.
      </p>
    );
  }
  const area = areas.find((cell) => cell.area === answer.area);
  const page = answer.kind === "answer" ? { href: answer.href, title: answer.title } : decisions.find((decision) => decision.area === answer.area)?.answer ?? null;
  return (
    <div className="ask-decision-answer" data-ask-kind={answer.kind}>
      <div>
        {answer.kind === "graded" ? (
          <>
            <p className="ask-decision-call" data-line-state={answer.state}>
              <LineStateIcon state={answer.state} />
              {answer.call}
            </p>
            <p className="text-fluid-base">{answer.why}</p>
            {answer.reads.length > 0 ? (
              <ul className="text-fluid-sm text-[var(--app-text-muted)]">
                {answer.reads.map((line) => <li key={line}>{answer.reads.length > 1 ? line : `The figures: ${line}.`}</li>)}
              </ul>
            ) : null}
            {answer.sizing ? <p className="text-fluid-sm text-[var(--app-text-muted)]">{answer.sizing}</p> : null}
          </>
        ) : (
          <>
            {/* A raise goes by the reader's cash, so a hold on fundraising isn't its answer (2026-12-29). */}
            {area?.holdLimit ? (
              <>
                <p className="ask-decision-call">Go by your cash first</p>
                <p className="text-fluid-base">{area.holdLimit}</p>
              </>
            ) : (
              <p className="ask-decision-call" data-line-state={area?.state}>
                {area ? <LineStateIcon state={area.state} /> : null}
                {area ? `${decisionAreaLabel(area.area)}: ${area.label.toLowerCase()}` : answer.title}
              </p>
            )}
            <p className="text-fluid-base">{answer.nearest ? "There's a full answer to this one." : "This is the closest answer on the site."}</p>
          </>
        )}
      </div>
      <dl>
        {area?.action ? (
          <div>
            <dt><AreaIcon area={area.area} /> This week’s rule for {decisionAreaLabel(area.area)}</dt>
            <dd>{area.action}.</dd>
          </div>
        ) : null}
        {area?.line ? (
          <div>
            <dt>{area.line.label}</dt>
            <dd>{area.line.text}</dd>
          </div>
        ) : null}
        {answer.kind === "graded" && answer.instead ? (
          <div>
            <dt>If you go ahead</dt>
            <dd>{answer.instead}</dd>
          </div>
        ) : null}
        {answer.kind === "graded" && answer.change ? (
          <div>
            <dt>What would change this</dt>
            <dd>{answer.change}</dd>
          </div>
        ) : null}
      </dl>
      <div className="ask-decision-next">
        {answer.kind === "graded" ? (
          <ClipboardActionRow
            label="Copy answer and link"
            state={getClipboardUiState("asked-decision", clipboard)}
            buttonVariant="pill"
            onClick={() => void clipboard.copyToClipboard(noteFor(text, answer, area), "asked-decision")}
          />
        ) : null}
        {page ? <ActionLink href={page.href} variant="inline" aria-label={page.title}>Read the full answer →</ActionLink> : null}
      </div>
      <div className="ask-decision-more">
        {children}
        {answer.kind === "graded" ? (
          <Fold tone="inline" summaryClassName="text-fluid-sm" summary="What this plan assumes">
            <ul className="mt-2 max-w-[60ch] list-disc space-y-1.5 pl-5 text-fluid-sm text-[var(--app-text-secondary)]">
              {answer.assumes.map((line) => <li key={line}>{line}</li>)}
              <li>{answer.guardrail}</li>
            </ul>
          </Fold>
        ) : null}
      </div>
    </div>
  );
}
