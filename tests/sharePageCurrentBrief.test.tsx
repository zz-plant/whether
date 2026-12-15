import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { isValidElement, type ReactNode } from "react";
import SharePage from "../app/share/page";
import { SharePageFormats } from "../app/share/sharePageFormats";
import { ChatPreview } from "../app/share/chatPreview";
import { macroSeries } from "../lib/macroSnapshot";
import { buildOperatingSnapshot } from "../lib/operatingState/snapshot";
import { resetOperatingSnapshotStore } from "../lib/operatingState/snapshotStore";
import { snapshotData } from "../lib/snapshot";

const originalFetch = globalThis.fetch;

beforeEach(async () => {
  globalThis.fetch = async () => {
    throw new Error("The current share artifact must not fetch around its OperatingSnapshot.");
  };
  const snapshot = buildOperatingSnapshot({
    treasury: snapshotData,
    macroSeries,
    now: new Date("2026-08-31T12:00:00.000Z"),
  });
  snapshot.weeklyCall = {
    ...snapshot.weeklyCall,
    currentCall: "Share the persisted call exactly.",
    actionNow: "Transmit the committed action.",
    pauseIf: "Pause if the snapshot cannot be read.",
    callChangesIf: "Re-open only from the next committed snapshot.",
  };
  await resetOperatingSnapshotStore().write(snapshot);
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetOperatingSnapshotStore();
});

/** The props a page hands every `component` in its tree, read without rendering it. */
const propsHandedTo = <P,>(node: ReactNode, component: (props: P) => ReactNode): P[] => {
  if (Array.isArray(node)) return node.flatMap((child: ReactNode) => propsHandedTo(child, component));
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  const own = node.type === component && isValidElement<P>(node) ? [node.props] : [];
  return [...own, ...propsHandedTo(node.props.children, component)];
};

const shareOptions = async () => {
  const options = propsHandedTo(await SharePage(), SharePageFormats)[0]?.options ?? [];
  const textOf = (id: string) => {
    const option = options.find((candidate) => candidate.id === id);
    return option?.kind === "text" ? option.text : "";
  };
  return { options, textOf };
};

describe("/share current weekly artifact", () => {
  it("opens on the Slack post, built from the persisted call", async () => {
    const html = renderToStaticMarkup(await SharePage());

    assert.match(html, /The week of Jun 15, 2026/, "the intro names the week the formats carry");
    assert.match(html, /data-share-format="slack-post"/, "the server renders the format the page opens on");
    // The short post leads with the week's one headline action (`weeklyHeadline`), the call.
    assert.match(html, /Share the persisted call exactly\./);
    assert.doesNotMatch(html, /Transmit the committed action\./, "the action is not a second headline");
    // The change condition under its own label, not the resume vocabulary.
    assert.match(html, /Conditions change if: Re-open only from the next committed snapshot\./);
    assert.doesNotMatch(html, /Macro signals.*operating posture/);
    assert.doesNotMatch(html, /Current regime and operating posture for the period/);
  });

  it("hands every other format the same persisted call, each under its own name", async () => {
    const { options, textOf } = await shareOptions();
    const fullBrief = textOf("full-brief");

    // The exports lead with the conditions label; "Posture" was the export header before the
    // 2026-09-22 copy pass renamed it, and is no longer a word the page prints.
    assert.match(fullBrief, /Conditions:/);
    assert.match(fullBrief, /^Guidance: /m);
    assert.match(fullBrief, /Pause if/);
    assert.match(fullBrief, /Share the persisted call exactly\./);
    // The meeting pack carries the Slack brief's per-area lines: each area's pause line here,
    // because no area is on hold on the bundled reading, so none prints a restart line.
    assert.match(textOf("meeting-pack"), /• Hiring: [^\n]+\n {2}Pause if: /);
    assert.doesNotMatch(textOf("meeting-pack"), /^ {2}Restart when: /m);
    assert.match(textOf("meeting-pack"), /Share the persisted call exactly\./);
    // The pause line under its label carries the condition only, not the rule's own verb.
    assert.match(textOf("slack-post"), /Pause if: The snapshot cannot be read\./);

    // Two Slack texts, kept on purpose and named apart: the short post and the full brief.
    assert.notEqual(textOf("slack-post"), fullBrief);
    const labels = options.map((option) => option.label);
    assert.equal(new Set(labels).size, labels.length, "no two formats share a name");
    for (const label of ["Slack post", "Full brief", "Meeting pack", "For your investors", "For your portfolio", "Ticket brief", "Email"]) {
      assert.ok(labels.includes(label), `offers ${label}`);
    }
  });

  it("offers the board slide as a file beside the images, and the investor update beside the copy formats", async () => {
    const html = renderToStaticMarkup(await SharePage());
    const { options } = await shareOptions();

    assert.match(html, /href="\/api\/export\/board-slide\?format=pptx&amp;stage=series-a"/);
    assert.match(html, /href="\/api\/export\/board-slide\?format=pdf&amp;stage=series-a"/);
    assert.match(html, /Download PPTX/);
    assert.match(html, /Download PDF/);
    // Every format is named in the picker the server renders, and each copy action says what it copies.
    assert.match(html, />For your investors</);
    assert.match(html, />For your portfolio</);
    const copyLabel = (id: string) => {
      const option = options.find((candidate) => candidate.id === id);
      return option?.copyLabel ?? "";
    };
    assert.equal(copyLabel("investor-update"), "Copy investor update");
    assert.equal(copyLabel("portfolio-note"), "Copy portfolio note");
  });

  /* The Slack post previewed as its own markup: asterisks, `> •` prefixes, a monospace block.
     The chat formats draw as the channel will now; the copy action still copies the text. */
  it("draws the chat formats as the channel shows them, with the copied text one tap away", async () => {
    const html = renderToStaticMarkup(await SharePage());
    const { options, textOf } = await shareOptions();

    assert.match(html, /data-chat-preview/, "the page opens on the Slack post, drawn");
    /* The post leads with the week's answer in bold (2026-11-18), as a person would type it. */
    assert.match(html, /<strong[^>]*>This week \([^)]+\): [^<]+<\/strong>/, "the bold answer is bold, not wrapped in asterisks");
    assert.match(html, /data-chat-quote/, "the quoted lines sit indented beside a hairline rule");
    // The exact text that copies is still on the page, behind the drawing.
    const raw = /<pre aria-label="Text of Slack post"[^>]*>([\s\S]*?)<\/pre>/.exec(html)?.[1] ?? "";
    assert.ok(raw.includes("*This week ("), "the text keeps its markup");
    /* Whichever page the post links, the frozen week or the live one: this fixture's
       Jun 17 reading has no frozen week, and it cited a later one until 2026-10-07. */
    const fullBrief = /Full brief: (https:\/\/\S+)/.exec(raw)?.[1];
    assert.ok(fullBrief, "the post carries its full-brief link");
    assert.ok(html.includes(`<a href="${fullBrief}"`), `the brief link is a link: ${fullBrief}`);

    // Decided per format: the chat formats draw; where the text is the artifact, it previews as text.
    const preview = (id: string) => {
      const option = options.find((candidate) => candidate.id === id);
      return option?.kind === "text" ? (option.preview ?? "text") : option?.kind;
    };
    assert.deepEqual(["slack-post", "full-brief"].map(preview), ["chat", "chat"]);
    assert.deepEqual(["meeting-pack", "agenda", "slide-text", "email", "citation", "ticket-brief", "portfolio-note"].map(preview), Array(7).fill("text"));
    assert.match(textOf("slack-post"), /^\*This week \(/, "the option still carries the markup it copies");
  });

  it("builds the drawing as nodes, so text that looks like markup stays text", () => {
    const html = renderToStaticMarkup(<ChatPreview label="Slack post" text={'*Hi* <img src=x onerror="alert(1)"> https://whether.work/brief'} />);
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /&lt;img src=x/);
    assert.match(html, /<strong[^>]*>Hi<\/strong>/);
  });

  /* The four file cards described a slide and a card and showed neither. The three slide files
     draw one slide, so they are one card with one picture; the brief card has its own. */
  it("shows each picture once, sized before it loads", async () => {
    const html = renderToStaticMarkup(await SharePage());
    const images = [...html.matchAll(/<img [^>]*>/g)].map(([tag]) => tag);

    assert.equal(images.length, 2, "one picture per distinct image");
    for (const tag of images) {
      assert.match(tag, /src="\/api\/image\/(slide|brief)\?stage=series-a"/);
      assert.match(tag, /width="1200"/);
      assert.match(tag, /height="(675|800)"/);
      assert.match(tag, /loading="lazy"/);
      assert.match(tag, /alt="[^"]{20,}"/, "the alt says what the picture shows");
    }
    for (const label of ["Download PPTX", "Download PDF", "Open SVG", "Open brief card"]) assert.match(html, new RegExp(label));
  });

  /* DD-041: the formats were stacked sections, about 5,700px on desktop with the Slack text drawn
     three times. One picker now, under one heading; the files and the embed keep their own. */
  it("groups the formats by who receives them, in one reading order", async () => {
    const { options } = await shareOptions();
    const groups = [...new Set(options.map((option) => option.group))];
    assert.deepEqual(groups, [
      "Team and tickets",
      "Leadership and board",
      "Investors and portfolio",
      "Citation and social",
    ]);
    for (const group of groups) {
      assert.ok(options.some((option) => option.group === group), `${group} carries a format`);
    }
    const html = renderToStaticMarkup(await SharePage());
    const positions = groups.map((group) => html.indexOf(group));
    assert.deepEqual([...positions].sort((a, b) => a - b), positions, "the picker lists the groups in that order");
  });

  it("draws one picker under one heading, and keeps the anchors other pages land on", async () => {
    const html = renderToStaticMarkup(await SharePage());
    const { options } = await shareOptions();

    for (const id of ["copy-call-heading", "share-files-heading"]) {
      const heading = new RegExp(`<h2 id="${id}" class="([^"]*)"`).exec(html);
      assert.ok(heading, `${id} renders as an h2`);
      assert.doesNotMatch(heading[1] ?? "", /type-eyebrow/, `${id} is a heading, not a label`);
    }
    assert.equal((html.match(/data-chat-preview/g) ?? []).length, 1, "one preview");
    assert.doesNotMatch(html, /Ready to paste/);
    const copy = html.indexOf("Copy Slack post");
    const preview = html.indexOf("data-chat-preview");
    const readings = html.indexOf("This week&#x27;s scores");
    assert.ok(copy > 0 && copy < preview && preview < readings, "copy is beside the preview heading, with readings below the preview");
    for (const id of ["formats", "image-artifacts"]) assert.match(html, new RegExp(`id="${id}"`));
    // The stacked page's anchors, and the formats folded on 2026-11-03, open the format that carries them.
    for (const id of ["slack-post", "ticket-brief", "agenda", "email"]) {
      assert.ok(options.some((option) => option.id === id), `${id} is still a format`);
    }
  });

  it("renders an inline runway picker on the investor update format", async () => {
    const { options } = await shareOptions();
    const investorOption = options.find((option) => option.kind === "investor");
    assert.ok(investorOption, "investor update format is present");
    const html = renderToStaticMarkup(
      <SharePageFormats
        options={[investorOption]}
        calendar={{ title: "Monday review", details: "Weekly check", feedUrl: "/calendar.ics" }}
      />,
    );
    assert.match(html, /data-share-runway-picker/);
    assert.match(html, /&lt;6 mo/);
    assert.match(html, /24\+ mo/);
    assert.match(html, /Pick your runway band below/);
  });
});
