import { NextRequest, NextResponse } from "next/server";
import { requireSlackSignature } from "../../../../../lib/api/slackSignature";
import { fetchWithTimeout } from "../../../../../lib/fetchWithTimeout";

interface SlackActionPayload {
  type: string;
  user: {
    id: string;
    username: string;
    name?: string;
  };
  actions: Array<{
    action_id: string;
    value?: string;
    text?: { text: string };
  }>;
  response_url?: string;
}

/* Slack posts interactive actions as `application/x-www-form-urlencoded` with the
   JSON under a `payload` field; the JSON shape is kept for direct callers. Both are
   parsed from the text the signature was checked against, not from a second read.
   JSON that does not parse is a bad payload like any other: null, so the caller's 400. */
const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/* The shape the handler reads before anything else: an object with a non-empty actions list. */
const isSlackActionPayload = (value: unknown): value is SlackActionPayload =>
  typeof value === "object"
  && value !== null
  && "actions" in value
  && Array.isArray(value.actions)
  && value.actions.length > 0;

const parseSlackActionPayload = (rawBody: string, contentType: string): SlackActionPayload | null => {
  let parsed: unknown = null;
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const rawPayload = new URLSearchParams(rawBody).get("payload");
    parsed = rawPayload ? parseJson(rawPayload) : null;
  } else if (contentType.includes("application/json")) {
    parsed = parseJson(rawBody);
  }
  return isSlackActionPayload(parsed) ? parsed : null;
};

/* Slack response URLs live at https://hooks.slack.com/actions/… and nowhere else. The
   signature check already proves the payload came from Slack; this also covers a leaked
   signing secret, so a forged payload cannot point the confirmation POST at a host of
   its choosing. The warning names the origin only — a path can carry a credential, and
   this one was chosen by whoever sent the payload. */
const SLACK_RESPONSE_URL_ORIGIN = "https://hooks.slack.com";

/* Slack drops an interaction this route has not answered within three seconds, and the
   confirmation POST below is awaited before the answer goes out; it gets two of them. */
const SLACK_RESPONSE_URL_TIMEOUT_MS = 2_000;

const slackResponseUrl = (candidate: string): string | null => {
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    console.warn("[slack-actions] ignoring response_url: not a URL");
    return null;
  }
  if (parsed.origin !== SLACK_RESPONSE_URL_ORIGIN) {
    console.warn(`[slack-actions] ignoring response_url outside ${SLACK_RESPONSE_URL_ORIGIN}: ${parsed.origin}`);
    return null;
  }
  return parsed.href;
};

export async function POST(request: NextRequest) {
  try {
    /* The signature covers the bytes on the wire, so the body is read as text once,
       before anything parses it — `request.formData()` would consume the stream. */
    const rawBody = await request.text();
    const denied = await requireSlackSignature(request, rawBody);
    if (denied) {
      return denied;
    }

    const contentType = request.headers.get("content-type") || "";
    const payload = parseSlackActionPayload(rawBody, contentType);

    if (!payload) {
      return NextResponse.json({ ok: false, error: "invalid_payload" }, { status: 400 });
    }

    const action = payload.actions[0];
    if (action === undefined) {
      return NextResponse.json({ ok: false, error: "invalid_payload" }, { status: 400 });
    }
    const actionId = action.action_id;
    const decisionId = action.value;

    // Handle decision audit actions. These confirm in-channel only; nothing is stored.
    if (actionId === "acknowledge_decision" || actionId === "revisit_decision" || actionId === "archive_decision") {
      // If Slack provided response_url, send an ephemeral in-channel confirmation
      const responseUrl = payload.response_url ? slackResponseUrl(payload.response_url) : null;
      if (responseUrl) {
        const statusText =
          actionId === "acknowledge_decision"
            ? "Status acknowledged by"
            : actionId === "revisit_decision"
              ? "Queued for team review by"
              : "Archived by";

        await fetchWithTimeout(fetch, responseUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            response_type: "ephemeral",
            text: `${statusText} @${payload.user.username || payload.user.name || "operator"}.`,
          }),
        }, SLACK_RESPONSE_URL_TIMEOUT_MS).catch(() => {});
      }

      return NextResponse.json({ ok: true, action: actionId, decisionId }, { status: 200 });
    }

    return NextResponse.json({ ok: true, action: actionId }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "internal_error" },
      { status: 500 },
    );
  }
}
