import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSlackSignature } from "../../../../../lib/api/slackSignature";
import { runInBackground } from "../../../../../lib/runtime/backgroundWork";
import { answerSlackPlan } from "../../../../../lib/slack/answerSlack";
import { postToSlackResponseUrl } from "../../../../../lib/slack/responseUrl";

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

const parseSlackPayload = (rawBody: string, contentType: string): unknown => {
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const rawPayload = new URLSearchParams(rawBody).get("payload");
    return rawPayload ? parseJson(rawPayload) : null;
  }
  return contentType.includes("application/json") ? parseJson(rawBody) : null;
};

/* Slack drops an interaction this route has not answered within three seconds, and the
   confirmation POST below is awaited before the answer goes out; it gets two of them. */
const SLACK_RESPONSE_URL_TIMEOUT_MS = 2_000;

/** "Check with Whether" on a message: the shortcut's name in Slack is the app's own (docs/developer/slack/manifest.json). */
const CHECK_PLAN_SHORTCUT = "check_plan";
const PLAN_ANSWER_TIMEOUT_MS = 5_000;

const messageShortcutSchema = z.object({
  type: z.literal("message_action"),
  callback_id: z.string(),
  response_url: z.string().optional(),
  message: z.object({ text: z.string().default("") }),
});

/* A shortcut has no reply of its own: Slack takes an empty 200 and the answer goes to the
   `response_url`, so it is worked out after the response is sent. */
const checkMessage = (text: string, responseUrl: string | undefined) => {
  void runInBackground("slack-check-plan", async () => {
    const answer = await answerSlackPlan(text, "/api/webhooks/slack/actions").catch(() => ({
      response_type: "ephemeral" as const,
      text: "Whether couldn't read this week's guidance. Try again in a minute.",
    }));
    /* The colleague's message is what was clicked; the answer goes beside it, never over it. */
    await postToSlackResponseUrl(responseUrl, { ...answer, replace_original: false }, PLAN_ANSWER_TIMEOUT_MS);
  });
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
    const payload = parseSlackPayload(rawBody, contentType);

    const shortcut = messageShortcutSchema.safeParse(payload);
    if (shortcut.success) {
      if (shortcut.data.callback_id === CHECK_PLAN_SHORTCUT) checkMessage(shortcut.data.message.text, shortcut.data.response_url);
      return new NextResponse(null, { status: 200 });
    }

    if (!isSlackActionPayload(payload)) {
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
      const statusText =
        actionId === "acknowledge_decision"
          ? "Status acknowledged by"
          : actionId === "revisit_decision"
            ? "Queued for team review by"
            : "Archived by";

      await postToSlackResponseUrl(payload.response_url, {
        response_type: "ephemeral",
        text: `${statusText} @${payload.user.username || payload.user.name || "operator"}.`,
      }, SLACK_RESPONSE_URL_TIMEOUT_MS);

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
