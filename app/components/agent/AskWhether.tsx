"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createBrowserSource, useBrowserSource } from "../browserSource";
import { z } from "zod";
import { ArrowRight } from "../../../packages/ui/src/icons";
import { siteUrl } from "../../../lib/siteUrl";
import { STORAGE_KEYS } from "../../../lib/storage/keys";
import { decisionAreaLabel, isDecisionArea } from "../../../lib/report/decisions/boundedDecisionRules";
import { DECISION_CONTRACT_LABELS } from "../../../lib/report/wording/reportCopy";
import { ActionLink } from "../ui/actionLink";
import { AgentActionCard } from "./AgentActionCard";
import { AgentHandoffMenu } from "./AgentHandoffMenu";
import { AgentTrustBar } from "./AgentTrustBar";
import { AsyncStatus, type AsyncState } from "./AsyncStatus";
import { CitationChip } from "./CitationChip";
import { CopyMenu } from "./CopyMenu";
import { FeedbackControl } from "./FeedbackControl";
import { TraceDrawer, type TraceStep } from "./TraceDrawer";

const decisionAnswerSchema = z.object({
  slug: z.string(),
  title: z.string(),
  permalink: z.string(),
  leadAnswer: z.string(),
  shortAnswer: z.string(),
  citation: z.string(),
  attributionSnippet: z.string(),
  currentStanding: z.object({
    recordDate: z.string(),
    conditions: z.string(),
    scores: z.object({ tightness: z.number(), riskAppetite: z.number() }),
  }),
  rulesInForce: z.array(
    z.object({
      area: z.string(),
      actionNow: z.string(),
      pauseIf: z.string(),
      resumeWhen: z.string(),
    }),
  ),
  reading: z.object({ heading: z.string(), lines: z.array(z.string()) }).optional(),
});

const planResultSchema = z.object({
  verdict: z.string().nullable(),
  headline: z.string(),
  nextStep: z.string().optional(),
  boundedGuardrail: z.string().optional(),
  reversalTrigger: z.string().optional(),
  reversibleAlternative: z.string().optional(),
  whatWouldChange: z.string().nullable().optional(),
  limit: z.string().nullable().optional(),
  commitments: z
    .array(z.object({ text: z.string(), verdict: z.string().nullable() }))
    .optional(),
  answerTopic: z.string().nullable().optional(),
});

const streamEventSchema = z.object({
  type: z.enum(["step", "result", "needs-approval", "error"]),
  label: z.string().optional(),
  detail: z.string().optional(),
  tool: z.string().optional(),
  result: z.unknown().optional(),
  question: z.string().optional(),
  message: z.string().optional(),
});

type StreamEvent = z.infer<typeof streamEventSchema>;
type DecisionAnswer = z.infer<typeof decisionAnswerSchema>;
type PlanResult = z.infer<typeof planResultSchema>;

const SUGGESTIONS = [
  "Should we hire now?",
  "Is it a good time to raise?",
  "Sign a three-year office lease",
] as const;

const streamAsk = async (
  params: Record<string, string>,
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
) => {
  const response = await fetch(`/api/agent/ask?${new URLSearchParams(params)}`, {
    headers: { accept: "application/x-ndjson" },
    signal,
  });
  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => "");
    let message = "The brief could not answer that. Try again.";
    try {
      const parsed: unknown = JSON.parse(text);
      const body = streamEventSchema.safeParse(parsed);
      if (body.success && body.data.message) message = body.data.message;
    } catch {
      // Keep the fallback sentence.
    }
    onEvent({ type: "error", message });
    return;
  }
  const handleLine = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const event = streamEventSchema.safeParse(parsed);
      if (event.success) onEvent(event.data);
    } catch {
      // Ignore a malformed progress line; the result event still decides.
    }
  };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      handleLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) handleLine(buffer);
};

const updateUrl = (question: string) => {
  const url = new URL(window.location.href);
  if (question) url.searchParams.set("ask", question);
  else url.searchParams.delete("ask");
  window.history.replaceState(window.history.state, "", url);
};

const readRecent = (): string[] => {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.askRecent) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
};

const recentQuestionsSource = createBrowserSource<string[]>({
  read: readRecent,
  serverValue: [],
  refreshOnSubscribe: true,
  isEqual: (left, right) => left.length === right.length && left.every((value, index) => value === right[index]),
});

const writeRecent = (question: string) => {
  try {
    const next = [question, ...readRecent().filter((item) => item !== question)].slice(0, 6);
    window.localStorage.setItem(STORAGE_KEYS.askRecent, JSON.stringify(next));
    recentQuestionsSource.refresh();
    return next;
  } catch {
    return [question];
  }
};

/**
 * Grounded question box: asks the same read-only tools an agent calls through a
 * streaming endpoint, renders the answer with citations, trace, copy/handoff and
 * feedback, and keeps recent questions in this browser.
 */
export function AskWhether({
  initialQuestion,
  id = "ask",
  className = "",
}: {
  initialQuestion?: string;
  id?: string;
  className?: string;
}) {
  const fieldId = `ask-whether-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const headingId = `${id}-heading`;
  const [text, setText] = useState(initialQuestion ?? "");
  const [asked, setAsked] = useState<string | null>(null);
  const [phase, setPhase] = useState<AsyncState>("idle");
  const [answer, setAnswer] = useState<DecisionAnswer | null>(null);
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [approvalQuestion, setApprovalQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toolsUsed, setToolsUsed] = useState<string[]>([]);
  const [trace, setTrace] = useState<TraceStep[]>([]);
  const recent = useBrowserSource(recentQuestionsSource);
  const abortRef = useRef<AbortController | null>(null);
  const autoRan = useRef(false);

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
  };

  const runPlan = async (question: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("running");
    setError(null);
    setPlan(null);
    setAnswer(null);
    setApprovalQuestion(null);
    setToolsUsed(["stress_test_plan"]);
    setTrace([]);
    let settled = false;
    try {
      await streamAsk(
        { planText: question },
        (event) => {
          if (event.type === "step" && event.label) {
            setTrace((previous) => [...previous, { label: event.label ?? "", detail: event.detail }]);
            return;
          }
          if (event.type === "result") {
            const parsed = planResultSchema.safeParse(event.result);
            if (!parsed.success) {
              setError("The stress-test answer was not readable.");
              setPhase("failed");
              settled = true;
              return;
            }
            setPlan(parsed.data);
            setPhase("complete");
            writeRecent(question);
            settled = true;
            return;
          }
          if (event.type === "error") {
            setError(event.message ?? "The plan could not be graded.");
            setPhase("failed");
            settled = true;
          }
        },
        controller.signal,
      );
      if (!settled && !controller.signal.aborted) {
        setError("The plan could not be graded.");
        setPhase("failed");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError("The brief could not be reached. Try again.");
      setPhase("failed");
    }
  };

  const ask = async (raw: string) => {
    const question = raw.trim();
    if (!question) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setText(question);
    setAsked(question);
    setPhase("running");
    setAnswer(null);
    setPlan(null);
    setApprovalQuestion(null);
    setError(null);
    setToolsUsed([]);
    setTrace([]);
    updateUrl(question);
    let settled = false;
    try {
      await streamAsk(
        { question },
        (event) => {
          if (event.type === "step" && event.label) {
            setTrace((previous) => [...previous, { label: event.label ?? "", detail: event.detail }]);
            return;
          }
          if (event.type === "result") {
            const parsed = decisionAnswerSchema.safeParse(event.result);
            if (parsed.success) {
              setAnswer(parsed.data);
              setToolsUsed([event.tool ?? "get_answer"]);
              setPhase("complete");
              writeRecent(question);
              settled = true;
              return;
            }
            setError("The answer was not readable.");
            setPhase("failed");
            settled = true;
            return;
          }
          if (event.type === "needs-approval") {
            setApprovalQuestion(event.question ?? question);
            setPhase("idle");
            settled = true;
            return;
          }
          if (event.type === "error") {
            setError(event.message ?? "No answer matched that question yet.");
            setPhase("failed");
            settled = true;
          }
        },
        controller.signal,
      );
      if (!settled && !controller.signal.aborted) {
        setError("No answer matched that question yet.");
        setPhase("failed");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError("The brief could not be reached. Try again.");
      setPhase("failed");
    }
  };

  useEffect(() => {
    if (!initialQuestion || autoRan.current) return;
    autoRan.current = true;
    void ask(initialQuestion);
  }, [initialQuestion]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(text);
  };

  const answerMarkdown = answer
    ? `# ${answer.title}\n\n${answer.leadAnswer}\n\nCitation: ${answer.citation}\n`
    : "";
  const planMarkdown = plan ? `# Stress test\n\n${plan.headline}\n\n${plan.boundedGuardrail ?? ""}\n` : "";
  const shareUrl = asked ? `${siteUrl}/resources?ask=${encodeURIComponent(asked)}` : "";

  return (
    <section id={id} aria-labelledby={headingId} className={`weather-section-stack ${className}`.trim()}>
      <div className="space-y-1">
        <h2 id={headingId} className="type-section">Ask the brief</h2>
        <p className="text-sm text-slate-300">
          Ask a decision question. Whether checks this week&rsquo;s guidance with the same read-only tools an agent calls, and
          shows its sources as it goes. Your question goes into this page&rsquo;s address, so leave out names and figures.
        </p>
      </div>
      <form onSubmit={onSubmit} className="space-y-2" data-ask-whether-form>
        <label htmlFor={fieldId} className="sr-only">Ask a question about this week&rsquo;s guidance</label>
        <div className="flex flex-wrap items-stretch gap-2">
          <input
            id={fieldId}
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Should we hire now?"
            autoComplete="off"
            maxLength={400}
            className="weather-input min-w-0 flex-1 basis-64 px-3 py-2"
          />
          <button
            type="submit"
            disabled={phase === "running"}
            className="weather-button-primary weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 px-4 py-2 text-fluid-sm font-semibold disabled:opacity-60"
          >
            Ask
            <ArrowRight aria-hidden="true" size={16} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-fluid-nano text-slate-400">
          <span>Try:</span>
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => void ask(suggestion)}
              className="weather-hit weather-focus-ring underline underline-offset-4 hover:text-slate-200"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </form>

      {recent.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-fluid-nano text-slate-400">
          <span>Recent:</span>
          {recent.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => void ask(question)}
              className="weather-hit weather-focus-ring rounded-md border border-[color:var(--border-subtle)] px-2 py-1 text-slate-300 hover:text-slate-100"
            >
              {question}
            </button>
          ))}
        </div>
      ) : null}

      <AsyncStatus
        state={phase === "complete" ? "idle" : phase}
        label={phase === "running" ? "Checking this week's guidance" : phase === "failed" ? "That question did not go through" : ""}
        detail={phase === "running" && trace.length > 0 ? trace[trace.length - 1]?.label : undefined}
        onCancel={phase === "running" ? cancel : undefined}
        onRetry={phase === "failed" && asked ? () => void ask(asked) : undefined}
      />

      {approvalQuestion ? (
        <AgentActionCard
          title="Check this plan against this week's conditions"
          description={`“${approvalQuestion}” reads like a decision to test, not a topic with a page of its own.`}
          detail="stress_test_plan · read-only"
          approveLabel="Run the stress test"
          onApprove={() => void runPlan(approvalQuestion)}
          onCancel={() => {
            setApprovalQuestion(null);
            setError(null);
          }}
          state={phase}
        />
      ) : null}

      {error ? (
        <p className="text-fluid-sm text-line-crossed-fg" role="alert">
          {error}{" "}
          {asked ? <ActionLink href="/resources#answers" variant="inline">Browse the answers</ActionLink> : null}
        </p>
      ) : null}

      {answer ? (
        <article data-ask-answer className="space-y-4 border-t border-[color:var(--border-subtle)] pt-4">
          <div className="space-y-2">
            <h3 className="type-section">{answer.title}</h3>
            <p className="max-w-prose text-fluid-lg leading-snug text-slate-100">{answer.leadAnswer}</p>
            <AgentTrustBar
              tools={toolsUsed}
              conditions={answer.currentStanding.conditions}
              recordDate={answer.currentStanding.recordDate}
            />
          </div>
          {answer.reading ? (
            <div className="space-y-1 text-fluid-sm text-slate-300">
              <p className="font-semibold text-slate-200">{answer.reading.heading}</p>
              {answer.reading.lines.map((line) => <p key={line}>{line}</p>)}
            </div>
          ) : null}
          <dl className="space-y-3 text-fluid-sm">
            {answer.rulesInForce.map((rule) => (
              <div key={rule.area} className="space-y-1 border-t border-[color:var(--border-subtle)] pt-3 first:border-t-0 first:pt-0">
                <dt className="font-semibold text-slate-200">{isDecisionArea(rule.area) ? decisionAreaLabel(rule.area) : rule.area}</dt>
                <dd className="text-slate-300">{rule.actionNow}</dd>
                <dd className="text-slate-400">{rule.pauseIf}</dd>
                <dd className="text-slate-400">{rule.resumeWhen}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap items-center gap-2 text-fluid-nano text-slate-400">
            <CitationChip
              source={{
                label: "Whether answer page",
                href: answer.permalink,
                observedAt: answer.currentStanding.recordDate,
                detail: answer.citation,
                quote: answer.attributionSnippet,
              }}
            />
            <span>Cite or copy the answer&rsquo;s own line.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ActionLink href={answer.permalink} variant="pill">Open answer</ActionLink>
            <CopyMenu
              items={[
                { label: "Markdown", value: answerMarkdown, hint: "Answer and citation" },
                { label: "JSON", value: JSON.stringify(answer, null, 2), hint: "The tool response" },
                { label: "Citation", value: answer.citation, hint: "One-line citation" },
                { label: "Link", value: shareUrl, hint: "This question and answer" },
              ]}
            />
            <AgentHandoffMenu prompt={`Read this Whether answer and cite it: ${answer.permalink}`} />
          </div>
          <TraceDrawer steps={trace} />
          <FeedbackControl subject={asked ?? answer.slug} />
        </article>
      ) : null}

      {plan ? (
        <article data-ask-answer className="space-y-4 border-t border-[color:var(--border-subtle)] pt-4">
          <div className="space-y-2">
            <h3 className="type-section">Stress test: {asked}</h3>
            <p className={`max-w-prose text-fluid-lg leading-snug ${plan.verdict === "DANGEROUS" ? "text-line-crossed-fg" : "text-slate-100"}`}>
              {plan.headline}
            </p>
            <AgentTrustBar tools={toolsUsed} mode="Read-only tool answer" />
          </div>
          <dl className="space-y-2 text-fluid-sm">
            {plan.boundedGuardrail ? <div><dt className="font-semibold text-slate-200">{DECISION_CONTRACT_LABELS.slot.threshold}</dt><dd className="text-slate-300">{plan.boundedGuardrail}</dd></div> : null}
            {plan.reversalTrigger ? <div><dt className="font-semibold text-slate-200">{DECISION_CONTRACT_LABELS.reversal.resumeWhen}</dt><dd className="text-slate-300">{plan.reversalTrigger}</dd></div> : null}
            {plan.reversibleAlternative ? <div><dt className="font-semibold text-slate-200">Reversible alternative</dt><dd className="text-slate-300">{plan.reversibleAlternative}</dd></div> : null}
            {plan.whatWouldChange ? <div><dt className="font-semibold text-slate-200">What would change it</dt><dd className="text-slate-300">{plan.whatWouldChange}</dd></div> : null}
            {plan.limit ? <div><dt className="font-semibold text-slate-200">Limit</dt><dd className="text-slate-300">{plan.limit}</dd></div> : null}
          </dl>
          {plan.commitments && plan.commitments.length > 0 ? (
            <ul className="space-y-1 text-fluid-sm text-slate-300">
              {plan.commitments.map((commitment, index) => (
                <li key={`${commitment.text}-${index}`}>
                  <span className="font-semibold text-slate-200">{commitment.text}</span>: {commitment.verdict ?? "not graded"}
                </li>
              ))}
            </ul>
          ) : null}
          {plan.nextStep ? <p className="text-fluid-sm text-slate-300">{plan.nextStep}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <CopyMenu
              items={[
                { label: "Markdown", value: planMarkdown, hint: "Stress-test answer" },
                { label: "JSON", value: JSON.stringify(plan, null, 2), hint: "The tool response" },
                { label: "Link", value: shareUrl, hint: "This question and answer" },
              ]}
            />
            <AgentHandoffMenu prompt={`Read this Whether stress test and cite it: ${shareUrl}`} />
          </div>
          <TraceDrawer steps={trace} />
          <FeedbackControl subject={asked ?? "stress-test"} />
        </article>
      ) : null}
    </section>
  );
}
