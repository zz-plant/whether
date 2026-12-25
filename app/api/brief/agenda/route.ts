import { buildVersionedApiEnvelope, jsonResponse } from "../../../../lib/api/edgeResponse";
import { buildMeetingDescription } from "../../../../lib/export/calendarFeed";
import { assembleCurrentWeekBrief } from "../../../../lib/report/brief/publishedBriefRecord";
import { buildCanonicalUrl } from "../../../../lib/seo";

export const revalidate = 0;
export const dynamic = "force-dynamic";

/**
 * This week's meeting agenda, from the live reading (#1787).
 *
 * `/calendar.ics` answers the agenda from the frozen record, which lands on Thursday, after the
 * Monday meeting it is for. This builds the same record from the reading behind the homepage and
 * renders it with the same function, so an invite kept up to date from here says on Monday what the
 * feed will say later. A reading that could not be published is refused, with `agenda` null, so a
 * script leaves the invite as it was rather than writing an old week into it.
 */
export async function GET() {
  const now = new Date();
  const current = await assembleCurrentWeekBrief({ now, route: "/api/brief/agenda" });
  /* The home page, not the week's permalink: that address does not exist until the freeze. */
  const link = buildCanonicalUrl("/");
  return jsonResponse(
    buildVersionedApiEnvelope({
      version: "v1",
      generatedAt: now.toISOString(),
      recordDate: current.recordDate,
      ready: current.ok,
      refusal: current.ok ? null : current.reason,
      agenda: current.ok ? buildMeetingDescription(current.record, link) : null,
      link,
    }),
  );
}
