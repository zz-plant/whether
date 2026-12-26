import { NextResponse } from "next/server";
import { AgentInputError } from "../../../../lib/agent/registry";
import { runAgentTool } from "../../../../lib/agent/tools";

export const dynamic = "force-dynamic";

const encoder = new TextEncoder();
const line = (event: unknown) => encoder.encode(`${JSON.stringify(event)}\n`);

/**
 * Progressive grounded ask: streams step events, then the same `get_answer` /
 * `stress_test_plan` result the plain GET tools return. NDJSON keeps it simple
 * and works behind Cloudflare Workers without a long-lived SSE connection.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const question = searchParams.get("question")?.trim() ?? "";
  const planText = searchParams.get("planText")?.trim() ?? "";
  if (!question && !planText) {
    return NextResponse.json({ error: "missing_question" }, { status: 400 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => {
        try {
          controller.enqueue(line(event));
        } catch {
          // The reader went away; the stream is already closed.
        }
      };
      try {
        if (planText) {
          send({ type: "step", label: "Reading the plan", detail: planText });
          send({ type: "step", label: "Checking against this week's conditions" });
          const result = await runAgentTool("stress_test_plan", { planText }, "http");
          send({ type: "result", tool: "stress_test_plan", result });
        } else {
          send({ type: "step", label: "Matching the question" });
          try {
            const result = await runAgentTool("get_answer", { question }, "http");
            const title = typeof Reflect.get(result, "title") === "string" ? Reflect.get(result, "title") : undefined;
            send({ type: "step", label: "Matched an answer page", ...(typeof title === "string" ? { detail: title } : {}) });
            send({ type: "step", label: "Read this week's conditions" });
            send({ type: "result", tool: "get_answer", result });
          } catch (error) {
            if (error instanceof AgentInputError) {
              const next = error.problems.find((problem) => problem.next)?.next;
              if (next === "stress_test_plan") {
                send({ type: "needs-approval", question, message: error.message });
              } else {
                send({ type: "error", message: error.message });
              }
            } else {
              throw error;
            }
          }
        }
      } catch {
        send({ type: "error", message: "The brief could not answer that. Try again." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
