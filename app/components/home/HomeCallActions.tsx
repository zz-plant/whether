import { HOME_MONDAY_EMAIL_HASH } from "../../../lib/report/home/homeSectionModel";
import type { HomeWeek } from "../../homePageModel";
import { CopyImageCardButton } from "../CopyImageCardButton";
import { SubscribeForm } from "../SubscribeForm";
import { ShareBriefButton } from "../shareBriefButton";

/**
 * The one Copy Brief (DD-005), under the card and its two reader
 * notes (which render nothing for most visits) rather than in it:
 * the card is what people screenshot, so a button inside it would
 * be in every picture. It lived in "Do and share" at the foot of
 * the page — about 2,560px down on desktop for a returning reader,
 * and folded away entirely on a first visit — which left the
 * page's canonical artifact action off the first screen. On a
 * first visit it folds with the brief: on a phone it pushed the
 * decision picker under the tab bar, and that question is the
 * one thing a first visit is asked.
 */
export function HomeCallActions({ week }: { week: HomeWeek }) {
  const { primaryCall, briefShareLines, briefSlackBlock, briefShareUrl, chosenArea } = week;
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-6 sm:mt-10">
      <div className="weather-brief-actions flex flex-wrap items-center gap-3">
        <ShareBriefButton text={primaryCall} lines={briefShareLines} slackBlock={briefSlackBlock} url={briefShareUrl} carryArea={{ initial: chosenArea ?? null }} showLabel />
        <CopyImageCardButton />
      </div>
      {/* The Monday email as a field beside the copy actions (2026-11-26; unified
          into one horizontal action bar sheet 2026-12-01). Alerts only and Slack
          stay on the full form below. */}
      {/* The page's one email call to action (2026-12-08): the restart links under
          held areas, the alert section and the quiet-week line all point here,
          and the other channels are one line under it. */}
      <div id={HOME_MONDAY_EMAIL_HASH} className="min-w-[min(100%,20rem)] flex-1 max-w-lg" data-print-hide>
        <SubscribeForm inline quiet moreHref="/share#subscribe-email" />
      </div>
    </div>
  );
}
