/**
 * Microsoft Teams' side of a chat post: which URLs are Teams webhooks, and the
 * Adaptive Card each post carries.
 *
 * Teams retired its Office 365 connectors, the connector-based incoming
 * webhooks on `*.webhook.office.com`, in May 2026. A channel now posts through
 * the Workflows app ("Send webhook alerts to a channel"), which hands out a URL
 * that takes a JSON message holding an Adaptive Card. Those URLs moved hosts
 * too: Power Automate's trigger URLs left `*.logic.azure.com` for
 * `*.environment.api.powerplatform.com` by November 2025. Both hosts pass the
 * check below (an Azure Logic App a team built itself still answers on the
 * first), with the trigger path every workflow URL carries; nothing else is
 * stored or posted to, because the server makes the request.
 *
 * The cards are built from the Slack text (`buildSlackBrief`, the alert bodies),
 * read through the same parser `/share` previews it with
 * (`lib/export/slackMrkdwn.ts`), so a Teams channel reads the post a Slack
 * channel reads, not a second wording of it. Each line is its own TextBlock:
 * Teams joins single newlines inside one block, which would run the brief's
 * lists together.
 */
import { parseSlackMrkdwn, type SlackInline } from "../export/slackMrkdwn";
import { siteUrl } from "../siteUrl";

const WORKFLOW_HOST_SUFFIXES = [".environment.api.powerplatform.com", ".logic.azure.com"];
const WORKFLOW_TRIGGER_PATH = /\/workflows\/[^/]+\/triggers\/[^/]+\/paths\/invoke$/;

export const isTeamsWebhookUrl = (value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  /* `URL` drops the default port, so the `:443` Microsoft prints reads as "". */
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  if (!WORKFLOW_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return false;
  return WORKFLOW_TRIGGER_PATH.test(url.pathname);
};

/** A connector webhook Teams no longer serves, so the form can say what to use instead. */
export const isRetiredTeamsConnectorUrl = (value: string): boolean => {
  try {
    const host = new URL(value.trim()).hostname.toLowerCase();
    return host.endsWith(".webhook.office.com") || host === "outlook.office.com";
  } catch {
    return false;
  }
};

/*
 * Teams rejects a webhook message over 28 KB. The ordinary brief is a fraction of
 * that; the margin is for the envelope and for a long held week.
 */
const TEAMS_MESSAGE_LIMIT_BYTES = 27_000;
const TRUNCATED_LINE = "… (truncated: the full brief is on the site)";

type TeamsCardElement = Record<string, unknown>;

const inlineToMarkdown = (inline: SlackInline): string => {
  switch (inline.kind) {
    case "bold":
      return `**${inline.text}**`;
    case "italic":
      return `_${inline.text}_`;
    case "link":
      return `[${inline.href}](${inline.href})`;
    default:
      return inline.text;
  }
};

/** Slack text as TextBlocks, one per line; a blank line becomes space above the next block. */
export const mrkdwnToTextBlocks = (text: string): TeamsCardElement[] => {
  const blocks: TeamsCardElement[] = [];
  let gap = false;
  for (const block of parseSlackMrkdwn(text)) {
    for (const line of block.lines) {
      const markdown = line.map(inlineToMarkdown).join("").trimEnd();
      if (markdown.trim() === "") {
        gap = blocks.length > 0;
        continue;
      }
      blocks.push({
        type: "TextBlock",
        text: markdown,
        wrap: true,
        spacing: gap ? "Medium" : "None",
        ...(block.quote ? { isSubtle: true } : {}),
      });
      gap = false;
    }
  }
  return blocks;
};

/** The message a Workflows webhook takes: one Adaptive Card attachment. */
const adaptiveCardMessage = (
  body: TeamsCardElement[],
  options: { actionTitle: string; fallbackText?: string },
) => ({
  type: "message",
  attachments: [
    {
      contentType: "application/vnd.microsoft.card.adaptive",
      contentUrl: null,
      content: {
        $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
        type: "AdaptiveCard",
        version: "1.4",
        ...(options.fallbackText ? { fallbackText: options.fallbackText } : {}),
        body,
        actions: [{ type: "Action.OpenUrl", title: options.actionTitle, url: siteUrl }],
        msteams: { width: "Full" },
      },
    },
  ],
});

export type TeamsMessage = ReturnType<typeof adaptiveCardMessage>;

const messageBytes = (message: TeamsMessage): number => new TextEncoder().encode(JSON.stringify(message)).length;

/** The bold marks the lead line carries, which the card's own weight replaces. */
const stripBold = (markdown: string) => markdown.replace(/^\*\*(.*)\*\*$/, "$1");

/**
 * The weekly brief as a card: the week's answer first, the rendered call when the
 * Monday cron captured one, then the rest of the brief, and a button to the site.
 * Past Teams' size limit the tail is cut, between lines, with a line saying so.
 */
export const buildTeamsBriefMessage = (
  briefText: string,
  options: { imageUrl?: string; recordDate: string; fallbackText?: string },
): TeamsMessage => {
  const [lead = "", ...rest] = briefText.split("\n");
  const leadBlocks = mrkdwnToTextBlocks(lead).map((block) => ({
    ...block,
    text: typeof block.text === "string" ? stripBold(block.text) : block.text,
    weight: "Bolder",
    size: "Medium",
  }));
  const image: TeamsCardElement[] = options.imageUrl
    ? [{ type: "Image", url: options.imageUrl, altText: `Whether weekly guidance card for ${options.recordDate}`, size: "Stretch" }]
    : [];
  const restBlocks = mrkdwnToTextBlocks(rest.join("\n"));

  const build = (tail: TeamsCardElement[]) =>
    adaptiveCardMessage([...leadBlocks, ...image, ...tail], {
      actionTitle: "Open the brief",
      fallbackText: options.fallbackText,
    });

  let message = build(restBlocks);
  if (messageBytes(message) <= TEAMS_MESSAGE_LIMIT_BYTES) return message;

  const kept = [...restBlocks];
  const marker: TeamsCardElement = { type: "TextBlock", text: TRUNCATED_LINE, wrap: true, spacing: "Medium", isSubtle: true };
  do {
    kept.pop();
    message = build([...kept, marker]);
  } while (kept.length > 0 && messageBytes(message) > TEAMS_MESSAGE_LIMIT_BYTES);
  return message;
};

/** The card every alert and pulse uses on Teams: a header, the body, and a button to the brief. */
export const teamsAlertMessage = (header: string, body: string): TeamsMessage =>
  adaptiveCardMessage(
    [{ type: "TextBlock", text: header, weight: "Bolder", size: "Large", wrap: true }, ...mrkdwnToTextBlocks(body)],
    { actionTitle: "View brief", fallbackText: header },
  );
