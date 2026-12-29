import { Fold } from "../ui/fold";

export type TraceStep = {
  label: string;
  detail?: string;
  href?: string;
};

/**
 * "Show your work": the inputs, tools and reading behind an agent answer, folded
 * so the answer stays first and the trace is one click away.
 */
export function TraceDrawer({
  steps,
  summary = "Show your work",
  className,
}: {
  steps: readonly TraceStep[];
  summary?: string;
  className?: string;
}) {
  if (steps.length === 0) return null;
  return (
    <Fold summary={summary} tone="label" className={className}>
      <ol className="mt-2 space-y-2 text-fluid-sm text-slate-300" data-agent-trace>
        {steps.map((step, index) => (
          <li key={`${step.label}-${index}`} className="flex gap-2">
            <span aria-hidden="true" className="font-mono text-slate-500">{index + 1}.</span>
            <span>
              <span className="font-semibold text-slate-200">{step.label}</span>
              {step.detail ? <span className="text-slate-400"> — {step.detail}</span> : null}
              {step.href ? (
                <>
                  {" "}
                  <a
                    href={step.href}
                    className="weather-hit weather-focus-ring text-[var(--accent-action)] underline underline-offset-4"
                  >
                    Open
                  </a>
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </Fold>
  );
}
