"use client";

import { ArrowRight } from "../../../packages/ui/src/icons";
import { useId, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { buildPlanTestHref } from "../../../lib/navigation/planningNavigation";
import type { RegimeAssessment } from "../../../lib/regimeEngine";
import { decisionAreaLabel } from "../../../lib/report/boundedDecisionRules";
import type { AreaDecision } from "../../../lib/report/home/areaDecision";
import type { AskedDecision } from "../../../lib/report/home/askDecision";
import { HOME_SECTIONS, type AreaStripModel } from "../../../lib/report/home/homeSectionModel";
import { ActionLink } from "../ui/actionLink";
import { AreaIcon, LineStateIcon } from "../ui/conceptIcons";
import { useOperatorProfile } from "../useOperatorProfile";
import { useOperatorStage } from "../useOperatorStage";
import { isPlainClick } from "./homeView";

/**
 * The decision box (2026-12-22): type a decision, get this week's rule for it.
 *
 * Everything the answer says is on the site already; the box saves the reader finding which
 * area their decision falls under. The rules load on the first press or focus, not with the
 * page, and run here. Without script the form opens the full test on /operate, which reads
 * the same plan from its address.
 */
const EXAMPLES = ["Sign a three-year office lease", "Raise our Series A", "Rewrite the app"];

const loadRules = () => Promise.all([import("../../../lib/report/home/askDecision"), import("../../answers/decisionPages")]);

export function AskDecision({
  assessment,
  areas,
  decisions,
}: {
  assessment: RegimeAssessment;
  areas: AreaStripModel["cells"];
  decisions: readonly AreaDecision[];
}) {
  const { id, heading, lead } = HOME_SECTIONS.ask;
  const headingId = `${id}-heading`;
  const noteId = useId();
  const field = useRef<HTMLInputElement>(null);
  const { profile } = useOperatorProfile();
  const { stage } = useOperatorStage();
  const [text, setText] = useState("");
  const [asked, setAsked] = useState<{ text: string; answer: AskedDecision } | null>(null);
  const [failed, setFailed] = useState(false);

  const ask = async (raw: string) => {
    const plan = raw.trim();
    if (!plan) {
      field.current?.focus();
      return;
    }
    try {
      const [{ answerAskedDecision }, { matchDecisionPage }] = await loadRules();
      setFailed(false);
      setAsked({ text: plan, answer: answerAskedDecision({ text: plan, assessment, profile, stage, held: areas.flatMap((cell) => (cell.state === "crossed" ? [cell.area] : [])), findAnswer: matchDecisionPage }) });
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

  return (
    <section id={id} data-page-section={id} tabIndex={-1} aria-labelledby={headingId} className="weather-section-stack ask-decision focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400" data-print-hide>
      <div className="space-y-2">
        <h2 id={headingId} className="type-section">{heading}</h2>
        <p className="max-w-[52ch] text-fluid-lg leading-snug text-[var(--app-text-secondary)]" data-section-lead id={noteId}>{lead}</p>
      </div>
      <form action="/operate#ops-decision-shield" method="get" className="ask-decision-form" onSubmit={onSubmit}>
        <input
          ref={field}
          name="plan"
          type="text"
          required
          maxLength={400}
          autoComplete="off"
          enterKeyHint="go"
          aria-labelledby={headingId}
          aria-describedby={noteId}
          placeholder="Hire two engineers at $180k each"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onFocus={() => void loadRules().catch(() => {})}
        />
        <button type="submit" aria-label="Check this decision"><ArrowRight aria-hidden="true" /></button>
      </form>
      <p className="ask-decision-examples text-fluid-sm text-[var(--app-text-muted)]">
        <span>Try:</span>
        {EXAMPLES.map((example) => (
          <a key={example} href={buildPlanTestHref(example)} onClick={onExample(example)} className="weather-hit underline underline-offset-4">{example}</a>
        ))}
      </p>
      <div aria-live="polite" data-ask-answer>
        {asked ? <Answer key={asked.text} text={asked.text} answer={asked.answer} areas={areas} decisions={decisions} /> : null}
        {failed ? <p className="text-fluid-base">The rules didn’t load. Try again, or <ActionLink href={buildPlanTestHref(text)} variant="inline">open the full test</ActionLink>.</p> : null}
      </div>
    </section>
  );
}

function Answer({
  text,
  answer,
  areas,
  decisions,
}: {
  text: string;
  answer: AskedDecision;
  areas: AreaStripModel["cells"];
  decisions: readonly AreaDecision[];
}) {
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
            <p className="ask-decision-call" data-line-state={area?.state}>
              {area ? <LineStateIcon state={area.state} /> : null}
              {area ? `${decisionAreaLabel(area.area)}: ${area.label.toLowerCase()}` : answer.title}
            </p>
            <p className="text-fluid-base">{answer.nearest ? "The site answers this one in full." : "This is the closest answer on the site."}</p>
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
      </dl>
      <p className="ask-decision-next text-fluid-sm">
        {answer.kind === "graded" ? <ActionLink href={buildPlanTestHref(text)} variant="inline">Size it against your cash →</ActionLink> : null}
        {page ? <ActionLink href={page.href} variant="inline" aria-label={page.title}>Read the full answer →</ActionLink> : null}
      </p>
    </div>
  );
}
