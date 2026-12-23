import { fetchWithTimeout } from "../fetchWithTimeout";

/* Slack response URLs live at https://hooks.slack.com/ and nowhere else. The signature check
   already proves a payload came from Slack; this also covers a leaked signing secret, so a forged
   payload cannot point a reply at a host of its choosing. The warning names the origin only: a path
   can carry a credential, and this one was chosen by whoever sent the payload. */
const SLACK_RESPONSE_URL_ORIGIN = "https://hooks.slack.com";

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

/** Posts a reply where Slack said to send it. A URL that is not Slack's, or a failed post, is dropped: there is no one else to tell. */
export const postToSlackResponseUrl = async (candidate: string | undefined, message: object, timeoutMs: number): Promise<void> => {
  const url = candidate ? slackResponseUrl(candidate) : null;
  if (!url) return;
  await fetchWithTimeout(fetch, url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  }, timeoutMs).catch(() => {});
};
