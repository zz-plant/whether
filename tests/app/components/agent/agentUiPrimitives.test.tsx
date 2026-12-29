import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentActionCard } from "../../../../app/components/agent/AgentActionCard";
import { AgentHandoffMenu } from "../../../../app/components/agent/AgentHandoffMenu";
import { AgentTrustBar } from "../../../../app/components/agent/AgentTrustBar";
import { AskWhether } from "../../../../app/components/agent/AskWhether";
import { AsyncStatus } from "../../../../app/components/agent/AsyncStatus";
import { CitationChip } from "../../../../app/components/agent/CitationChip";
import { CopyMenu } from "../../../../app/components/agent/CopyMenu";
import { DropZone } from "../../../../app/components/agent/DropZone";
import { FeedbackControl } from "../../../../app/components/agent/FeedbackControl";
import { ResultViewer } from "../../../../app/components/agent/ResultViewer";
import { TraceDrawer } from "../../../../app/components/agent/TraceDrawer";

describe("agent UI primitives", () => {
  it("renders a citation popover with its source and quote action", () => {
    const html = renderToStaticMarkup(
      <CitationChip
        source={{
          label: "Whether answer page",
          href: "/answers/should-we-freeze-or-selectively-hire",
          observedAt: "2026-12-22",
          detail: "This week's standing.",
          quote: "A quote to copy.",
        }}
      />,
    );
    assert.match(html, /popover="auto"/);
    assert.match(html, /Whether answer page/);
    assert.match(html, /Copy quote/);
    assert.match(html, /Observed 2026-12-22/);
  });

  it("renders the trust bar, trace drawer and feedback control", () => {
    const trust = renderToStaticMarkup(<AgentTrustBar tools={["get_answer"]} conditions="Freezing" recordDate="2026-12-22" />);
    assert.match(trust, /Grounded in/);
    assert.match(trust, /get_answer/);
    assert.match(trust, /Freezing/);

    const trace = renderToStaticMarkup(<TraceDrawer steps={[{ label: "Read the plan", detail: "Hire two engineers" }]} />);
    assert.match(trace, /Show your work/);
    assert.match(trace, /Read the plan/);

    const feedback = renderToStaticMarkup(<FeedbackControl subject="hire" />);
    assert.match(feedback, /Was this useful/);
    assert.match(feedback, /Not useful/);
  });

  it("renders copy, handoff, async and result primitives", () => {
    const copy = renderToStaticMarkup(<CopyMenu items={[{ label: "Markdown", value: "# Answer" }]} />);
    assert.match(copy, /Copy as/);
    assert.match(copy, /aria-haspopup="menu"/);

    const handoff = renderToStaticMarkup(<AgentHandoffMenu prompt="Read this answer" />);
    assert.match(handoff, /Use in an assistant/);
    assert.match(handoff, /claude\.ai/);
    assert.match(handoff, /Copy MCP config/);

    const running = renderToStaticMarkup(<AsyncStatus state="running" label="Checking" onCancel={() => {}} />);
    assert.match(running, /Checking/);
    assert.match(running, /Cancel/);

    const result = renderToStaticMarkup(<ResultViewer value={'{"ok":true}'} rawValue={'{"ok":true}'} />);
    assert.match(result, /Copy result/);
    assert.match(result, /pretty/i);
    assert.match(result, /raw/i);
  });

  it("renders the drop zone, action card and ask composer", () => {
    const drop = renderToStaticMarkup(<DropZone label="Portfolio CSV" value="name,stage" onChange={() => {}} privacyNote="Stays in your browser." />);
    assert.match(drop, /drop a CSV or text file/i);
    assert.match(drop, /Choose file/);
    assert.match(drop, /Stays in your browser/);

    const action = renderToStaticMarkup(
      <AgentActionCard
        title="Check this plan"
        description="A plan to test."
        approveLabel="Run the stress test"
        onApprove={() => {}}
        onCancel={() => {}}
      />,
    );
    assert.match(action, /Check this plan/);
    assert.match(action, /Run the stress test/);
    assert.match(action, /Read-only/);

    const ask = renderToStaticMarkup(<AskWhether initialQuestion="Should we hire now?" />);
    assert.match(ask, /Ask the brief/);
    assert.match(ask, /Should we hire now\?/);
    assert.match(ask, /Ask/);
  });
});
