# `app/components/agent` agent guide

Shared UI primitives for agent-era surfaces. Prefer these over one-off markup when a page
cites, copies, hands off, streams, approves or evaluates an answer.

## Primitives

- `AskWhether` — grounded question box with `?ask=` URL state, suggestions, `get_answer` →
  `stress_test_plan` fallback, and the full answer/approval presentation.
- `CitationChip` — inline source marker that opens a native popover with observation date,
  detail, source link and copy-quote.
- `CopyMenu` — “Copy as” menu for Markdown, JSON, citation and share links.
- `AgentHandoffMenu` — open in Claude / ChatGPT / Perplexity, copy MCP config, API docs.
- `AgentTrustBar` — compact “Grounded in” line (tools, conditions, reading date).
- `AsyncStatus` — running / complete / failed line with cancel and retry.
- `TraceDrawer` — folded “Show your work” list of inputs and tool steps.
- `ResultViewer` — pretty/raw structured result with copy and download.
- `DropZone` — drag/drop, file picker and paste field with a privacy note.
- `FeedbackControl` — device-local “Was this useful?” with reason chips.
- `AgentActionCard` — read-only action preview with approve/cancel.

## Rules

- **Use the shared primitive first.** New one-off citation, copy, handoff, status, result,
  drop-zone or feedback markup needs a reason an existing primitive cannot carry it.
- **Client islands are SSR-safe.** Never read `window` during render; read it in an event
  handler or effect. Use `useId` for popover/menu ids and avoid `as` casts — narrow with
  `instanceof` or a schema.
- **Valid HTML nesting.** A popover/dialog contains block content, so never render a
  `CitationChip` or `CopyTextButton` inside a `<p>`; wrap the line in a `<div>`.
- **Answers are addressable.** Keep the question or selected answer in the URL (`?ask=`) and
  offer a copy-link action beside the answer.
- **Copy is honest.** A tool answer names the tool and the reading date; feedback that stays
  on the device says so. Copy actions that are not the guidance pass `activationCommitment={null}`.
- **Tests.** A new primitive or client island needs a render test under
  `tests/app/components/` and an interaction test when it has state (open/close, loading,
  error, approval, copy).
- **Docs.** Update this file or the relevant agent guide when the primitive contract changes.
