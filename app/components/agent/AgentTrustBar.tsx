/**
 * The compact grounding line beside an agent answer: which read-only tools answered,
 * which week's reading grounded it, and that it is a deterministic tool result.
 */
export function AgentTrustBar({
  tools,
  recordDate,
  conditions,
  mode = "Read-only tool answer",
  className = "",
}: {
  tools: readonly string[];
  recordDate?: string;
  conditions?: string;
  mode?: string;
  className?: string;
}) {
  return (
    <p
      data-agent-trust
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-fluid-nano text-slate-400 ${className}`.trim()}
    >
      <span className="font-mono uppercase tracking-wider text-slate-400">Grounded in</span>
      {tools.map((tool, index) => (
        <span key={tool} className="font-mono text-slate-300">
          {index > 0 ? <span aria-hidden="true">· </span> : null}
          {tool}
        </span>
      ))}
      {conditions ? <span>· {conditions}</span> : null}
      {recordDate ? <span>· Data as of {recordDate}</span> : null}
      <span>· {mode}</span>
    </p>
  );
}
