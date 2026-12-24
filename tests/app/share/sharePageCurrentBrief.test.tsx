import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { isValidElement, type ReactNode } from "react";
import SharePage from "../../../app/share/page";
import { SharePageFormats } from "../../../app/share/sharePageFormats";
import { ChatPreview } from "../../../app/share/chatPreview";
import { macroSeries } from "../../../lib/macroSnapshot";
import { buildOperatingSnapshot } from "../../../lib/operatingState/snapshot";
import { resetOperatingSnapshotStore } from "../../../lib/operatingState/snapshotStore";
import { snapshotData } from "../../../lib/snapshot";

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

const calendar = { title: "Monday review", details: "Weekly check", feedUrl: "/calendar.ics" };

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
    for (const label of ["Slack post", "Full brief", "Meeting pack", "Board slide", "Investor update", "Portfolio note", "Ticket brief", "Email"]) {
      assert.ok(labels.includes(label), `offers ${label}`);
    }
  });

  it("answers the board with the slide itself, and says what each copy action copies", async () => {
    const { options } = await shareOptions();
    const slide = options.filter((option) => option.audience === "board")[0];
    assert.equal(slide?.id, "board-slide", "the board's first version is the slide, not a text about it");
    assert.equal(slide?.kind, "slide");
    const html = renderToStaticMarkup(<SharePageFormats options={slide ? [slide] : []} calendar={calendar} />);
    for (const format of ["pptx", "pdf"]) {
      assert.ok(html.includes(`href="/api/export/board-slide?format=${format}&amp;stage=series-a"`), `the ${format} is one press away`);
    }
    for (const label of ["Download PPTX", "Download PDF", "Open SVG", "Copy as a slide"]) assert.ok(html.includes(label), label);
    assert.match(html, /Pick your own stage on the brief/, "a reader who picked no stage is not told they did");
    const copyLabel = (id: string) => {
      const option = options.find((candidate) => candidate.id === id);
      return option && option.kind !== "slide" ? option.copyLabel : "";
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

  /* The picture goes where it is attached: beside the Slack post and the social posts, and
     beside nothing a ticket or a letter would not carry it with. */
  it("puts the picture beside the posts it goes with, sized before it loads", async () => {
    const html = renderToStaticMarkup(await SharePage());
    const { options } = await shareOptions();
    const images = [...html.matchAll(/<img [^>]*>/g)].map(([tag]) => tag);
    assert.equal(images.length, 1, "the page opens on the Slack post and its picture");
    const tag = images[0] ?? "";
    assert.match(tag, /src="\/api\/image\/brief\?stage=series-a"/);
    assert.match(tag, /width="1200" height="800"|height="800" width="1200"/);
    assert.match(tag, /loading="lazy"/);
    assert.match(tag, /alt="[^"]{20,}"/, "the alt says what the picture shows");
    const pictured = options.filter((option) => option.kind === "text" && option.withPicture).map((option) => option.id);
    assert.deepEqual(pictured, ["slack-post", "linkedin-post", "x-post", "bluesky-post"]);
  });

  /* Until 2026-12-22 the page opened on a list of thirteen formats and asked nothing. */
  it("asks who it is for, and gives each audience one version first", async () => {
    const { options } = await shareOptions();
    const byAudience: Record<string, string[]> = {};
    for (const option of options) (byAudience[option.audience] ??= []).push(option.id);
    assert.deepEqual(byAudience, {
      team: ["slack-post", "full-brief", "ticket-brief", "team-note"],
      leadership: ["email", "agenda", "meeting-pack"],
      board: ["board-slide", "slide-text", "board-memo"],
      vendors: ["vendor-terms"],
      investors: ["investor-update"],
      portfolio: ["portfolio-note"],
      public: ["linkedin-post", "x-post", "bluesky-post", "citation"],
    });
    const html = renderToStaticMarkup(await SharePage());
    const positions = ["Your team", "Your leadership", "Your board", "Your investors", "Your portfolio", "Your vendors", "The public"].map((label) => html.indexOf(`>${label}<`));
    assert.ok(positions.every((position) => position > 0), "every audience is named before anything is pressed");
    assert.deepEqual([...positions].sort((a, b) => a - b), positions, "in the order the versions run");
  });

  it("hands the browser this week's own lines for the versions with the reader's figures", async () => {
    const { options } = await shareOptions();
    const weeks = options.flatMap((option) => (option.kind === "private" ? [option.week] : []));
    assert.equal(weeks.length, 3);
    for (const week of weeks) {
      assert.equal(week.call, "Share the persisted call exactly.");
      assert.equal(week.areas.length, 5);
      const spending = week.areas.find(({ label }) => label === "Spending");
      assert.equal(spending?.pauseIf, `Funding pressure > ${week.spendingLines.pause}`);
      assert.match(spending?.restartWhen ?? "", new RegExp(`^Funding pressure < ${week.spendingLines.restart}\\b`));
      assert.equal(spending?.onHold, week.spendingLines.reading > week.spendingLines.pause);
    }
  });

  it("draws one version under one question, and keeps the anchors other pages land on", async () => {
    const html = renderToStaticMarkup(await SharePage());
    const heading = /<h2 id="copy-call-heading" class="([^"]*)">([^<]*)</.exec(html);
    assert.equal(heading?.[2], "Who is it for?");
    assert.doesNotMatch(heading?.[1] ?? "", /type-eyebrow/, "a heading, not a label");
    assert.equal((html.match(/data-chat-preview/g) ?? []).length, 1, "one preview");
    const copy = html.indexOf("Copy Slack post");
    const preview = html.indexOf("data-chat-preview");
    const readings = html.indexOf("This week&#x27;s scores");
    assert.ok(copy > 0 && copy < preview && preview < readings, "copy comes before the preview, with readings below it");

    /* Every version's own link, the stacked page's anchors, the formats folded on 2026-11-03,
       and the files' old section: each is an element, so the browser lands there unaided. */
    const { options } = await shareOptions();
    const retired = ["meeting-slack", "tickets-kanban", "standup", "meeting-snippet", "work-item-tags", "pull-policies", "role-memos", "image-artifacts"];
    for (const id of [...options.map((option) => option.id), ...retired, "formats", "embed", "share-elsewhere", "reusable-visuals", "share-subscribe", "subscribe-email"]) {
      assert.equal(html.split(` id="${id}"`).length - 1, 1, `#${id} lands on exactly one element`);
    }
  });

  it("renders an inline runway picker on the investor update format", async () => {
    const { options } = await shareOptions();
    const investorOption = options.find((option) => option.kind === "investor");
    assert.ok(investorOption, "investor update format is present");
    const html = renderToStaticMarkup(
      <SharePageFormats
        options={[investorOption]}
        calendar={calendar}
      />,
    );
    assert.match(html, /data-share-runway-picker/);
    assert.match(html, /&lt;6 mo/);
    assert.match(html, /24\+ mo/);
    assert.match(html, /Pick your runway band below/);
  });
});
