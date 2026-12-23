import { buildMondayAgendaDescription, MONDAY_HOLD_TITLE } from "../components/calendarButton";
import { buildMondayReviewFile } from "../../lib/export/calendarFeed";

export const revalidate = 3600;

/**
 * The repeating Monday review as a file, for Outlook and Apple Calendar. Its own address, not a
 * parameter on `/calendar.ics`: that one is a feed a calendar subscribes to, this one is opened once.
 */
export function GET() {
  return new Response(buildMondayReviewFile({ title: MONDAY_HOLD_TITLE, description: buildMondayAgendaDescription(), now: new Date() }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="whether-monday-review.ics"',
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
