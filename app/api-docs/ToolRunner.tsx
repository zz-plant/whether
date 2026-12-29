"use client";

import { useId, useState, type FormEvent } from "react";
import { Fold } from "../components/ui/fold";
import { AgentTrustBar } from "../components/agent/AgentTrustBar";
import { AsyncStatus } from "../components/agent/AsyncStatus";
import { ResultViewer } from "../components/agent/ResultViewer";

type RunnableTool = {
  name: string;
  title: string;
  description: string;
  arguments: readonly { name: string; required: boolean; type: string | null; values: readonly string[] | null }[];
  example: Record<string, string | number>;
};

type Run = { request: string; status: number; ms: number; bytes: number; body: string; raw: string };

const firstSentence = (text: string) => /^.*?[.](?= [A-Z]|$)/.exec(text)?.[0] ?? text;
const startingValues = (tool: RunnableTool) => Object.fromEntries(Object.entries(tool.example).map(([name, value]) => [name, String(value)]));
const requestFor = (tool: string, values: Record<string, string>) =>
  `/api/mcp?${new URLSearchParams({ tool, ...Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== "")) })}`;

/**
 * Any agent tool, run from the page (2026-12-22): pick one, change what it is asked, and read
 * the answer an agent would get. It is the plain-GET door every caller has, so the request
 * line can be copied into a terminal and gives the same answer.
 */
export function ToolRunner({ tools }: { tools: readonly RunnableTool[] }) {
  const ids = useId();
  const [tool, setTool] = useState(tools[0]);
  const [values, setValues] = useState(() => (tools[0] ? startingValues(tools[0]) : {}));
  const [run, setRun] = useState<Run | null>(null);
  const [state, setState] = useState<"idle" | "running" | "failed">("idle");
  if (!tool) return null;
  const request = requestFor(tool.name, values);
  const asked = tool.arguments.filter((argument) => argument.required || argument.name in tool.example);
  const rest = tool.arguments.filter((argument) => !asked.includes(argument));

  const choose = (name: string) => {
    const next = tools.find((candidate) => candidate.name === name);
    if (!next) return;
    setTool(next);
    setValues(startingValues(next));
    setRun(null);
    setState("idle");
  };
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setState("running");
    const started = performance.now();
    try {
      const response = await fetch(request, { headers: { accept: "application/json" } });
      const text = await response.text();
      const parsed: unknown = JSON.parse(text);
      setRun({
        request,
        status: response.status,
        ms: Math.round(performance.now() - started),
        bytes: text.length,
        body: JSON.stringify(parsed, null, 2),
        raw: JSON.stringify(parsed),
      });
      setState("idle");
    } catch {
      setRun(null);
      setState("failed");
    }
  };

  const field = (argument: RunnableTool["arguments"][number]) => (
    <div key={argument.name}>
      <label htmlFor={`${ids}-${argument.name}`}>
        <code>{argument.name}</code>
        {argument.required ? " (required)" : ""}
      </label>
      {argument.values ? (
        <select
          id={`${ids}-${argument.name}`}
          value={values[argument.name] ?? ""}
          onChange={(event) => setValues((current) => ({ ...current, [argument.name]: event.target.value }))}
        >
          {argument.required ? null : <option value="">Not set</option>}
          {argument.values.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      ) : (
        <input
          id={`${ids}-${argument.name}`}
          type="text"
          inputMode={argument.type === "number" ? "decimal" : undefined}
          required={argument.required}
          autoComplete="off"
          spellCheck={false}
          value={values[argument.name] ?? ""}
          onChange={(event) => setValues((current) => ({ ...current, [argument.name]: event.target.value }))}
        />
      )}
    </div>
  );

  return (
    <form className="tool-runner" onSubmit={(event) => void onSubmit(event)}>
      <div className="tool-runner-ask">
        <label htmlFor={`${ids}-tool`}>Tool</label>
        <select id={`${ids}-tool`} value={tool.name} onChange={(event) => choose(event.target.value)}>
          {tools.map(({ name }) => <option key={name} value={name}>{name}</option>)}
        </select>
        <p className="text-fluid-sm text-[var(--app-text-secondary)]">{firstSentence(tool.description)}</p>
        {asked.map(field)}
        {rest.length > 0 ? (
          <Fold key={tool.name} tone="label" className="tool-runner-more space-y-2" summary={`${rest.length} more ${rest.length === 1 ? "setting" : "settings"}`}>
            {rest.map(field)}
          </Fold>
        ) : null}
        <button type="submit" disabled={state === "running"} className="weather-button-primary min-h-11 px-6">
          {state === "running" ? "Running…" : "Run it"}
        </button>
      </div>
      <div className="tool-runner-answer">
        <p><code>GET {request}</code></p>
        <AsyncStatus
          state={state === "running" ? "running" : state === "failed" ? "failed" : run ? "complete" : "idle"}
          label={state === "running" ? "Running the tool" : state === "failed" ? "The request didn’t go through" : run ? "Answered" : ""}
          detail={run ? `${run.status === 200 ? "Answered" : `Refused (${run.status})`} in ${run.ms} ms, ${Math.max(1, Math.round(run.bytes / 1024))} KB` : state === "failed" ? "Check your connection and run it again." : undefined}
        />
        {run ? (
          <>
            <AgentTrustBar tools={[tool.name]} mode="Read-only tool response" />
            <ResultViewer value={run.body} rawValue={run.raw} filename={`${tool.name}.json`} />
          </>
        ) : (
          <p className="tool-runner-empty text-fluid-sm text-[var(--app-text-muted)]">You’ll see the answer an agent would get here.</p>
        )}
      </div>
    </form>
  );
}
