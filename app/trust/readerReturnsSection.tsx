import { ReportSection } from "../components/reportSection";

/**
 * The one number the product was built to move: whether anyone came back.
 *
 * `lib/activationFunnel.ts` fires `returned` on a reader who opens the brief in a later ISO
 * week than the one they last read. Every surface dispatched it and, until this section,
 * nothing read it back — so `ROADMAP.md`'s "fix the funnel leak before adding surface" could
 * not be answered without a credentialed script run by hand.
 *
 * ## It reads KV, not Analytics Engine
 *
 * The number is stored by the Monday cron step (`recordActivationFunnel`), and this section
 * reads that stored record. The obvious alternative — calling `loadActivationFunnelReport`
 * from the page — would put a paged, multi-query read of a third-party SQL API on the render
 * path of a page that already has a 10s report deadline, for a figure that changes once a
 * week. This way the page does one KV get, the external read happens on a schedule where a
 * failure is a logged cron step rather than a slow page, and the number survives a run that
 * could not reach Analytics Engine instead of disappearing.
 *
 * ## The copy is the reporter's, not this file's
 *
 * `formatActivationFunnelLine` and `formatLandingPathsLine` own the sentences, so the lines
 * here and the line the cron logs are the same claim. What this file adds is the sentence
 * around them: what a return is, that the count is events and not people, and when the
 * figure was taken. On a page whose subject is how much to trust the numbers, an undated
 * count is the one number on it that cannot be trusted.
 *
 * The per-page line was added with the role and company hubs (2026-12-13), when the
 * cross-product pages under them were retired on a click count and the hubs were kept on
 * the condition that their own arrivals could be seen. A subscribe is counted on the page
 * whose form sent it, not attributed to an earlier visit: no event carries identity, so
 * that page's number is not the share of arrivals who subscribed.
 */

// Date only, and in UTC: the record is written by a scheduled run, so it has no reader's
// timezone to speak for. Formatting it in the viewer's zone would move the stamp a day
// either side of the run that produced it.
const recordDateFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
});

type ReaderReturnsProps = {
  /** Null when no weekly run has ever written a record. */
  line: string | null;
  /** Where last week's visits landed, per page. Null when the record has no path counts. */
  pathsLine: string | null;
  /** When the stored record was written, for the stamp. */
  generatedAt: string;
};

export function ReaderReturnsSection({ line, pathsLine, generatedAt }: ReaderReturnsProps) {
  /*
   * No stored record yet, or a record whose two weeks both held nothing. Same rule as
   * `RunHistorySection` on an unconfigured read: a section that would say "0" when the
   * truth is "we have not measured" is worse than no section, so it renders nothing and
   * the rail's index entry goes with it.
   */
  if (!line) return null;

  return (
    <ReportSection
      id="reader-returns"
      title="Reader returns"
      description="How many browsers came back to the brief in a later week."
    >
      <p className="text-sm text-slate-100">{line}</p>
      {pathsLine ? <p className="mt-2 text-sm text-slate-200">{pathsLine}</p> : null}
      <p className="mt-2 text-xs leading-5 text-slate-400">
        A count of browsers, not a headcount. Each one counts at most once a week, and someone who reads on two devices counts twice. Recorded{" "}
        {recordDateFormat.format(new Date(generatedAt))}.
      </p>
    </ReportSection>
  );
}
