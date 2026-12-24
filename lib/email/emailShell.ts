/**
 * The frame every Whether email is sent in: the dark page, the title, the
 * button to the brief, the disclaimer, and the footer links with the
 * one-click unsubscribe.
 *
 * There were three. `lib/alert/alertTemplates.ts` had `baseHtml`;
 * `lib/email/sendWeeklyBrief.ts` carried a copy of it inline; and the
 * month-end pulse had its own, with no footer and no unsubscribe link in the
 * HTML part. The copy is why the 2026-09-17 fix that resolved the weekly
 * email's links through `lib/siteUrl` never reached the alerts: their shell,
 * their unsubscribe URL and their text bodies still wrote the production
 * origin, so a preview deployment mailed links to production. One shell, one
 * origin.
 */
import { siteUrl } from "../siteUrl";
import { OG_BG, OG_RULE, OG_TEXT, OG_TEXT_MUTED, OG_TEXT_SECONDARY } from "../image/ogTheme";
import { SHARE_REFERRAL_PARAM, SHARE_REFERRAL_VALUE } from "../report/brief/briefArtifact";
import { HOME_MONDAY_EMAIL_HASH } from "../report/home/homeSectionModel";

/** Escapes text for an HTML body or a quoted attribute. The one copy every email uses. */
export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * The one-click unsubscribe URL for a subscriber token, or null without one.
 *
 * `/api/email/unsubscribe` has always worked and nothing has ever linked to it: no
 * template in this repo carried the link, on either mail stream. That was tolerable
 * while alert mail reached nobody; it is not, now that an opt-in actually enrolls
 * someone. A missing token yields no link rather than a broken one.
 */
const buildUnsubscribeUrl = (token: string | null | undefined, baseUrl: string): string | null =>
  token ? `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(token)}` : null;

const unsubscribeFooterHtml = (token: string | null | undefined, baseUrl: string): string => {
  const url = buildUnsubscribeUrl(token, baseUrl);
  return url
    ? ` · <a href="${url}" style="color:${OG_TEXT_MUTED};text-decoration:underline;">Unsubscribe</a>`
    : "";
};

/*
 * The ask for a reader who got a forwarded copy (2026-12-01). A forwarded mail was a
 * dead end: its links led to the brief and to the sender's own unsubscribe link, and
 * nothing to a subscription of the reader's own. The link is the homepage marked as a
 * share (`?ref=share`, the tag every paste carries), so the reader gets the shared-arrival
 * note and the visit counts as a shared link, and it opens on the Monday email form.
 * Only mail to a subscriber carries it, which is the mail with an unsubscribe token: the
 * failure notice to the owner has neither.
 */
const FORWARD_INVITE_QUESTION = "Forwarded to you?";
const FORWARD_INVITE_ACTION = "Get the Monday email";

const buildForwardInviteUrl = (baseUrl: string) =>
  `${baseUrl}/?${SHARE_REFERRAL_PARAM}=${SHARE_REFERRAL_VALUE}#${HOME_MONDAY_EMAIL_HASH}`;

const forwardInviteHtml = (token: string | null | undefined, baseUrl: string): string =>
  token
    ? `<p style="margin-top:24px;font-size:0.8rem;color:${OG_TEXT_SECONDARY};">${FORWARD_INVITE_QUESTION} <a href="${buildForwardInviteUrl(baseUrl)}" style="color:${OG_TEXT};text-decoration:underline;">${FORWARD_INVITE_ACTION}</a></p>`
    : "";

/**
 * The closing lines of a subscriber's plain-text mail: the ask for a forwarded copy's
 * reader, then the one-click unsubscribe. Nothing without a token.
 *
 * `baseUrl` is the origin the mail was sent from, so a preview's footer link
 * reaches the preview's subscribers (`lib/email/publicBaseUrl.ts`). It defaults
 * to the production origin for a caller with no request behind it.
 */
export const subscriberFooterText = (
  token: string | null | undefined,
  baseUrl: string = siteUrl,
): string[] => {
  const url = buildUnsubscribeUrl(token, baseUrl);
  return url
    ? [`${FORWARD_INVITE_QUESTION} ${FORWARD_INVITE_ACTION}: ${buildForwardInviteUrl(baseUrl)}`, `Unsubscribe: ${url}`]
    : [];
};

/**
 * The headers that make a mail client's own unsubscribe button work.
 *
 * RFC 8058 one-click needs both: `List-Unsubscribe` names the URL, and
 * `List-Unsubscribe-Post` says a bare POST to it is a valid unsubscribe. Gmail
 * and Apple Mail only draw the button when both are present; without them the
 * endpoint still works, but only from the footer link, two clicks in.
 *
 * Only for an https link. Cloudflare's send refuses a `List-Unsubscribe` that
 * names an http one, and refuses the whole message with it rather than dropping
 * the header (developers.cloudflare.com/email-service/reference/headers/), so an
 * http header would cost the reader the mail, not the button. The only http
 * origin a request can choose is a developer's machine (`lib/email/publicBaseUrl.ts`).
 */
export const unsubscribeHeaders = (
  token: string | null | undefined,
  baseUrl: string = siteUrl,
): Record<string, string> => {
  const url = buildUnsubscribeUrl(token, baseUrl);
  return url?.startsWith("https://")
    ? { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    : {};
};

/** The plain-text part's closing lines, under the body. */
export const emailTextFooter = (
  token: string | null | undefined,
  baseUrl: string = siteUrl,
): string[] => [
  `---`,
  `Whether · weekly operating brief`,
  ...subscriberFooterText(token, baseUrl),
];

/**
 * The HTML part. `body` is markup the caller built; `title` is text and is
 * escaped here. The colours are the site's dark theme (lib/image/ogTheme.ts):
 * the night-chart ground, the ink, and the button filled with the ink as the
 * site's primary is.
 */
/**
 * A picture beside the title, such as the weekly email's bee (2026-12-08). A hosted
 * file, since mail clients draw no inline SVG; `alt` is empty where the body already
 * says what it shows, so a client that blocks images prints nothing in its place.
 */
type EmailHeaderImage = { src: string; alt: string; size: number };

const titleHtml = (title: string) =>
  `<h1 style="font-size:1.25rem;font-weight:600;margin:0 0 4px;color:${OG_TEXT};">${escapeHtml(title)}</h1>`;

/* A table, not flex: Outlook's Word engine lays out nothing else side by side. */
const headerHtml = (title: string, image?: EmailHeaderImage) =>
  image
    ? [
        `<table role="presentation" style="border-collapse:collapse;margin:0 0 16px;"><tr>`,
        `<td style="padding:0 16px 0 0;vertical-align:middle;"><img src="${escapeHtml(image.src)}" width="${image.size}" height="${image.size}" alt="${escapeHtml(image.alt)}" style="display:block;border:0;border-radius:12px;" /></td>`,
        `<td style="vertical-align:middle;">${titleHtml(title)}</td>`,
        `</tr></table>`,
      ].join("")
    : titleHtml(title);

export const renderEmailShell = ({
  title,
  body,
  unsubscribeToken,
  baseUrl = siteUrl,
  headerImage,
}: {
  title: string;
  body: string;
  unsubscribeToken?: string | null;
  /** The origin this mail was sent from; see `lib/email/publicBaseUrl.ts`. */
  baseUrl?: string;
  headerImage?: EmailHeaderImage;
}): string =>
  [
    `<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;background:${OG_BG};color:${OG_TEXT_SECONDARY};">`,
    headerHtml(title, headerImage),
    body,
    `<div style="margin-top:24px;">`,
    `<a href="${baseUrl}" style="display:inline-block;padding:12px 24px;border-radius:8px;background:${OG_TEXT};color:${OG_BG};text-decoration:none;font-weight:600;font-size:0.9rem;">View full brief →</a>`,
    `</div>`,
    `<p style="margin-top:32px;font-size:0.75rem;color:${OG_TEXT_MUTED};">Based on public data. Your situation may vary.</p>`,
    forwardInviteHtml(unsubscribeToken, baseUrl),
    `<hr style="border:none;border-top:1px solid ${OG_RULE};margin-top:24px;" />`,
    `<table role="presentation" style="width:100%;border-collapse:collapse;"><tr>`,
    `<td style="font-size:0.7rem;color:${OG_TEXT_MUTED};padding-top:12px;">`,
    `<a href="${baseUrl}/signals#formula-reference" style="color:${OG_TEXT_MUTED};text-decoration:underline;">Methodology</a>`,
    ` · `,
    `<a href="${baseUrl}/share" style="color:${OG_TEXT_MUTED};text-decoration:underline;">Share</a>`,
    ` · `,
    `<a href="${baseUrl}" style="color:${OG_TEXT_MUTED};text-decoration:underline;">whether.work</a>`,
    unsubscribeFooterHtml(unsubscribeToken, baseUrl),
    `</td></tr></table>`,
    `</body></html>`,
  ].join("\n");
