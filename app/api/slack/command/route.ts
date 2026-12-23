import { NextResponse } from "next/server";
import { requireSlackSignature } from "../../../../lib/api/slackSignature";
import { runInBackground } from "../../../../lib/runtime/backgroundWork";
import { answerSlackCommand } from "../../../../lib/slack/answerSlack";
import { postToSlackResponseUrl } from "../../../../lib/slack/responseUrl";
import { withDeadline } from "../../../../lib/withDeadline";

/* Slack shows "operation_timeout" to the person who typed if nothing answers in three seconds. */
const ANSWER_WITHIN_MS = 2_000;
const LATE_ANSWER_TIMEOUT_MS = 5_000;
const ROUTE = "/api/slack/command";

const ephemeral = (text: string) => ({ response_type: "ephemeral" as const, text });

/**
 * `/whether <plan>` and `/whether standup` in Slack (#1783).
 *
 * Signed by Slack or refused. The answer goes back in the response, which only the person who
 * typed sees; a cold reading that takes longer than Slack waits is answered at the `response_url`
 * Slack sent with the command. The text is worked out here and neither stored nor logged.
 */
export async function POST(request: Request) {
  /* The signature covers the bytes on the wire, so the body is read as text before it is parsed. */
  const rawBody = await request.text();
  const denied = await requireSlackSignature(request, rawBody);
  if (denied) return denied;

  const form = new URLSearchParams(rawBody);
  if (!form.has("command")) return NextResponse.json({ ok: false, error: "invalid_payload" }, { status: 400 });

  const answer = answerSlackCommand(form.get("text") ?? "", ROUTE).catch((error: unknown) => {
    console.error("[slack-command] could not answer", error instanceof Error ? error.name : "unknown");
    return ephemeral("Whether couldn't read this week's guidance. Try again in a minute.");
  });
  try {
    return NextResponse.json(await withDeadline(answer, ANSWER_WITHIN_MS, "slack-command"));
  } catch {
    const responseUrl = form.get("response_url") ?? undefined;
    void runInBackground("slack-command", async () =>
      postToSlackResponseUrl(responseUrl, { ...(await answer), replace_original: true }, LATE_ANSWER_TIMEOUT_MS));
    return NextResponse.json(ephemeral("Checking against this week's guidance…"));
  }
}
