import { NextResponse } from "next/server";
import { readJsonObject } from "../../../../lib/api/jsonBody";
import { isRetiredTeamsConnectorUrl, isTeamsWebhookUrl, teamsAlertMessage } from "../../../../lib/teams/teamsCard";
import { getTeamsWebhookStore } from "../../../../lib/teams/teamsWebhookStore";
import { RateLimitedError, rateLimitedResponse } from "../../../../lib/runtime/rateLimit";
import { fetchWithTimeout } from "../../../../lib/fetchWithTimeout";
import { parseRolePresets } from "../../../../lib/alert/alertEvaluator";

/*
 * A Workflows webhook queues the run and answers 202 at once; the card lands in
 * the channel a few seconds later. The bound is for the reader waiting on the form.
 */
const TEAMS_PING_TIMEOUT_MS = 5_000;

const INVALID_URL_ERROR =
  "Valid Microsoft Teams workflow webhook URL required. In the channel, open Workflows, choose \"Send webhook alerts to a channel\", and paste the URL it gives you.";
const RETIRED_CONNECTOR_ERROR =
  "That is an Office 365 connector webhook, which Teams has retired. In the channel, open Workflows, choose \"Send webhook alerts to a channel\", and paste the new URL instead.";

export async function POST(request: Request) {
  try {
    const body = await readJsonObject(request);
    const webhookUrl = typeof body.webhookUrl === "string" ? body.webhookUrl.trim() : "";
    const channelName = typeof body.channelName === "string" ? body.channelName.trim() : undefined;
    const alertRoles = parseRolePresets(body.alertRoles);

    if (webhookUrl && isRetiredTeamsConnectorUrl(webhookUrl)) {
      return NextResponse.json({ ok: false, error: RETIRED_CONNECTOR_ERROR }, { status: 400 });
    }
    if (!webhookUrl || !isTeamsWebhookUrl(webhookUrl)) {
      return NextResponse.json({ ok: false, error: INVALID_URL_ERROR }, { status: 400 });
    }

    // Post a welcome card, which both proves the workflow is on and tells the channel what to expect.
    const welcome = teamsAlertMessage(
      "Whether weekly brief connected",
      `This channel${channelName ? ` (${channelName})` : ""} is now connected to Whether. Expect the weekly brief every Monday, plus an alert if conditions change mid-week.\n\n*What each brief carries:*\n• This week's guidance and what changed\n• What to do now, with the pause and restart lines for each area\n• What would change the guidance\n\nTo stop delivery, turn off or delete this workflow in Teams. Whether removes it automatically.`,
    );
    const pingResponse = await fetchWithTimeout(fetch, webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(welcome),
    }, TEAMS_PING_TIMEOUT_MS);

    if (!pingResponse.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Teams rejected the webhook verification (HTTP ${pingResponse.status}). Check that the workflow is turned on and the URL is complete.`,
        },
        { status: 400 },
      );
    }

    const store = getTeamsWebhookStore();
    const subscription = await store.subscribe(webhookUrl, { channelName, alertRoles });

    return NextResponse.json({
      ok: true,
      message: `Connected successfully${channelName ? ` to ${channelName}` : ""}. A welcome card is on its way to the channel.`,
      channelName: subscription.channelName,
    });
  } catch (error) {
    if (error instanceof RateLimitedError) {
      return rateLimitedResponse(error.retryAfterSeconds);
    }
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
