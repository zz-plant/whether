# Agent tools (`lib/agent/`)

What an AI agent can ask the site. The MCP server, plain GET calls, the manifest, `/llms.txt` and `/api-docs` all read this one list. [The agent interface guide](../../docs/agents/agent-interface.md) has the contract.

- **Add a tool once,** with `defineTool` in `tools.ts` (or `extendedTools.ts`): a name, a description that says when to use it, zod inputs, one example that works, a `run`. Every transport picks it up. Name it in the interface guide too; `tests/lib/agent/agentDiscoveryParity.test.ts` fails until you do.
- **Inputs are in `inputs.ts`,** in the words a caller would send: the engine's key or the name on the site, in any case.
- **A refusal teaches.** Say what was wrong and list what would be accepted. Never answer an unknown value as if it were known.
- **Tools read.** Nothing here writes, sends or stores. Don't record a caller's arguments; `/privacy` says they aren't.
- **Say how fresh the answer is.** Guidance carries `buildUseConstraint` and refuses automation on a saved copy.
- **`registry.ts` knows nothing about Whether.** Keep product words out of it.
- **Changing an output breaks callers.** Add fields; don't rename or remove one without checking `lib/agentState.ts`, `packages/sdk/`, the CLI and the spreadsheet function.
- **Test** with `tests/lib/agent/agentTools.test.ts`, `tests/lib/agentInterface.test.ts` and `tests/app/api/apiMcpToolShim.test.ts`.
