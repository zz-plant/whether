/**
 * Registers the agent tools with the browser's WebMCP API, for an agent working in the page.
 *
 * The page shipped an object of its own at `document.modelContext` until 2026-12-22 and never
 * called `registerTool`, so a browser that has WebMCP was told of no tools, and one that has
 * not was handed something that looked like it. Nothing is defined here now: where the browser
 * has no WebMCP this does nothing, and fetches nothing.
 *
 * The tools are asked for (`tools/list`) rather than imported, because importing
 * `lib/agent/tools.ts` would put the engine in every page. So there is no second list to drift:
 * the names, descriptions and schemas are the ones `/api/mcp` serves, and each call goes to it.
 *
 * The API has two shapes. The 2026-12-18 draft registers on `window.toolManager`, with what an
 * agent reads under `naturalLanguageProperties`. Chrome, whose trial of it runs to version 162,
 * registers a flat object on `document.modelContext`.
 * https://webmachinelearning.github.io/webmcp/ and https://developer.chrome.com/docs/ai/webmcp
 */

type ToolProperties = {
  title?: string;
  description: string;
  inputSchema: object;
  outputSchema: object;
  annotations: { readOnlyHint: true };
};

type ToolExecute = (input?: Record<string, unknown>, options?: { signal?: AbortSignal }) => Promise<unknown>;

type ToolHost<Tool> = {
  registerTool: (tool: Tool, options: { signal: AbortSignal }) => Promise<unknown> | undefined;
  /** Tells an agent the tools are still on their way. Chrome has it from version 160. */
  waitForToolsUntil?: (registered: Promise<unknown>) => void;
};

declare global {
  interface Window {
    toolManager?: ToolHost<{ name: string; naturalLanguageProperties: ToolProperties; execute: ToolExecute }>;
  }
  interface Document {
    modelContext?: Partial<ToolHost<{ name: string; execute: ToolExecute } & ToolProperties>>;
  }
}

/** A tool as `tools/list` answers it. */
type ListedTool = {
  name: string;
  title?: string;
  description: string;
  inputSchema: object;
  outputSchema?: object;
  annotations?: { readOnlyHint?: boolean };
};

type ToolCallResult = {
  content: { text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

/** The request a page sends `/api/mcp`. */
export const buildWebMcpRequest = (method: string, params: Record<string, unknown>, signal?: AbortSignal): RequestInit => ({
  method: "POST",
  // The streamable-HTTP transport answers 406 unless Accept names both, and a browser fetch
  // sends a wildcard by default. The server replies in JSON (enableJsonResponse).
  headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  signal,
});

const askServer = async <Result>(method: string, params: Record<string, unknown>, signal?: AbortSignal): Promise<Result> => {
  const response = await fetch("/api/mcp", buildWebMcpRequest(method, params, signal));
  const answer: { result?: Result; error?: { message: string } } = await response.json();
  if (answer.result === undefined) throw new Error(answer.error?.message ?? `/api/mcp answered ${response.status}.`);
  return answer.result;
};

const REFUSAL_SCHEMA = {
  type: "object",
  properties: { refused: { type: "string", description: "Why the call was refused, and what would have worked." } },
  required: ["refused"],
};

/* A refusal says what would have worked, and WebMCP drops the message of a call that throws. So
   it is an answer, and the schema allows for it: an agent may discard one that does not fit. */
const describeTool = ({ title, description, inputSchema, outputSchema }: ListedTool): ToolProperties => ({
  title,
  description,
  inputSchema,
  outputSchema: outputSchema ? { type: "object", anyOf: [outputSchema, REFUSAL_SCHEMA] } : { type: "object" },
  annotations: { readOnlyHint: true },
});

const callTool =
  (name: string): ToolExecute =>
  async (input = {}, options) => {
    const { content, structuredContent, isError } = await askServer<ToolCallResult>("tools/call", { name, arguments: input }, options?.signal);
    return isError ? { refused: content.map(({ text }) => text).join("\n") } : structuredContent;
  };

/**
 * Offers this browser's agents every tool that only reads, where it has WebMCP. Returns the
 * cleanup, which unregisters them.
 */
export const offerWebMcpTools = (
  { toolManager }: Pick<Window, "toolManager">,
  { modelContext }: Pick<Document, "modelContext">,
): (() => void) => {
  const page = new AbortController();
  const { signal } = page;
  const stop = () => page.abort();

  const register = (tool: ListedTool) => {
    const { name } = tool;
    const execute = callTool(name);
    return toolManager
      ? toolManager.registerTool({ name, naturalLanguageProperties: describeTool(tool), execute }, { signal })
      : modelContext?.registerTool?.({ name, ...describeTool(tool), execute }, { signal });
  };

  if (!toolManager && !modelContext?.registerTool) return stop;

  const registerAll = async () => {
    try {
      const { tools } = await askServer<{ tools: ListedTool[] }>("tools/list", {}, signal);
      if (signal.aborted) return;
      await Promise.allSettled(tools.filter((tool) => tool.annotations?.readOnlyHint).map(async (tool) => register(tool)));
    } catch {
      // The page is for its reader first: without the list there are no tools, and nothing to show.
    }
  };

  const registered = registerAll();
  try {
    (toolManager ?? modelContext)?.waitForToolsUntil?.(registered);
  } catch {
    // A page whose embedder has not allowed it tools is refused here, as each registration is.
  }
  return stop;
};
