import { getSubscriberStore } from "../../../../lib/email/subscriberStore";
import { confirmationLead, describeConfirmation, describeSubscription } from "../../../../lib/email/subscriptionFlow";
import { ACTION_HOME_LINK, actionForm, actionPage, actionParagraph, postedToken } from "../../../../lib/email/actionPage";

/*
 * Opening the link shows what it would change; only the button changes it.
 *
 * Until 2026-10-02 a GET applied the change. Mail filters that open every link to
 * scan it (Outlook Safe Links, Proofpoint) would then confirm a change on behalf of
 * a reader who never saw it, which defeats holding a change for the inbox at all.
 */

/* It does not say "use the newest email": the request that retired this link may
   be someone else's, and the newest email describes theirs. */
const DEAD_LINK =
  "This link has expired, was already used, or was replaced by a newer request for this address. If you got a newer email, check that it describes what you asked for before you confirm. If you still want this change, ask again at whether.work.";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) return actionPage("Link incomplete", actionParagraph("This confirmation link is missing its code. Open it from the email again."), 400);

  const pending = await getSubscriberStore().getPendingConfirmation(token);
  const confirmation = pending ? describeConfirmation(pending) : null;
  if (!confirmation) return actionPage("Link no longer works", actionParagraph(DEAD_LINK) + ACTION_HOME_LINK, 410);

  return actionPage(
    confirmation.kind === "subscribe" ? "Confirm your subscription" : "Confirm a change",
    actionParagraph(confirmationLead(confirmation)) + actionForm("/api/email/verify", token, "Confirm"),
  );
}

export async function POST(request: Request) {
  const token = await postedToken(request);
  if (!token) return actionPage("Link incomplete", actionParagraph("This confirmation is missing its code. Open the link from the email again."), 400);

  try {
    const confirmed = await getSubscriberStore().verifyEmail(token);
    if (!confirmed) return actionPage("Link no longer works", actionParagraph(DEAD_LINK) + ACTION_HOME_LINK, 410);
    const standing = confirmed.active
      ? `This address now gets ${describeSubscription({ ...confirmed, pendingPlanLines: confirmed.planLines })}.`
      : "We don't send anything to this address.";
    const homeParams = new URLSearchParams();
    if (confirmed.stage) homeParams.set("stage", confirmed.stage);
    if (confirmed.runwayBand) homeParams.set("runway", confirmed.runwayBand);
    const homeHref = homeParams.size > 0 ? `/?${homeParams.toString()}` : "/";
    const returnLink = `<a href='${homeHref}' style='display:inline-block;margin-top:16px;padding:8px 16px;border-radius:4px;background:#0f1419;color:#f6f8fb;text-decoration:none;font-size:0.9rem;'>Return to Whether</a>`;
    return actionPage("Confirmed", actionParagraph(`${standing} Every email has an unsubscribe link.`) + returnLink);
  } catch {
    return actionPage("Something went wrong", actionParagraph("The confirmation didn't go through. Try the link again in a minute.") + ACTION_HOME_LINK, 500);
  }
}
