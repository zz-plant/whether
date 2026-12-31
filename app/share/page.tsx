import { Fragment } from "react";
import { getRegimePublicLabel } from "../../lib/regimePresentation";
import type { Metadata } from "next";
import { liveWeekLabel } from "../../lib/report/brief/publishedBriefs";
import { buildPageMetadata } from "../../lib/seo";
import { ReportShell, type ReportShellModel } from "../components/reportShell";
import { ActionLink, PlainActionLink } from "../components/ui/actionLink";
import { Fold } from "../components/ui/fold";
import { CopyTextButton } from "../components/copyTextButton";
import { SharePageFormats, type ShareFormatOption } from "./sharePageFormats";
import { PortfolioWhiteLabelStudio } from "./portfolioWhiteLabelStudio";
import { BriefArtifactScript } from "../components/briefArtifactScript";
import { briefArtifactOf, briefSourceFromReportData, buildBriefDocument } from "../../lib/report/brief/briefDocument";
import { formatBriefArtifact } from "../../lib/report/brief/briefArtifact";
import { briefReadingLines, buildBoardSlideBullets } from "../../lib/export/briefBuilders";
import { buildAreaRows } from "../operate/areaRows";
import { buildPrivateArtifactWeek } from "../../lib/export/privateArtifactWeek";
import { MONTH_END_RECORD_CSV_PATH } from "../../lib/report/history/monthEndRecordPaths";
import { buildPortfolioNote } from "../../lib/export/portfolioNote";
import { buildIssueTrackerMarkdownBrief } from "../../lib/export/issueTrackerBrief";
import {
  buildWeeklyOperatorBriefPayload,
  buildWeeklyOperatorBriefPlainText,
} from "../../lib/export/weeklyOperatorBrief";
import { buildInvestorUpdateSnippetParts } from "../../lib/export/investorUpdateSnippet";
import { formatSourceFooter } from "../../lib/export/exportTerms";
import { buildAssistantLinks } from "../../lib/export/askAssistant";
import { CALENDAR_FEED_PATH } from "../../lib/export/calendarFeed";
import { buildOEmbedDiscoveryUrl } from "../../lib/export/oembed";
import { buildSocialComposeUrl, formatSocialPost, type SocialNetwork } from "../../lib/export/socialPosts";
import { DECISION_CONTRACT_LABELS } from "../../lib/report/wording/reportCopy";
import { loadWeeklyBriefSnapshot } from "../../lib/report/brief/weeklyBriefSnapshot";
import { buildTrustStripProps } from "../../lib/report/signals/evidenceReaderModel";
import { buildDegradedSourceRows } from "../../lib/report/data/sourceHealth";
import { getMonthlyRegimeHistory } from "../../lib/summary/monthlyRegimeHistory";
import { siteUrl } from "../../lib/siteUrl";
import { embedSnippet } from "../../lib/export/embedSnippet";
import { utilityLinks } from "../../lib/navigation/informationArchitecture";

export const revalidate = 300;

// No "| Whether" in the title: the root layout's title template already appends
// it, so carrying the brand here rendered "… | Whether | Whether".
/* Through the shared builder: with no `openGraph` of its own the page inherited
   the root layout's, so a shared /share link previewed as the homepage — its
   title, its description and its URL. The live card is the right one here: the
   page exists to hand this week's brief to someone else. */
const shareMetadata = buildPageMetadata({
  title: "Share this week's guidance",
  description:
    "Copy this week's Whether guidance for Slack, a slide or a citation. Add a meeting pack or calendar hold, or embed a live brief in a newsletter or wiki.",
  path: "/share",
  imageAlt: "This week's Whether guidance",
  imageParams: { template: "report" },
});
/* oEmbed discovery, as on the homepage: a /share link pasted into Notion or Coda opens the embed. */
export const metadata: Metadata = {
  ...shareMetadata,
  alternates: { ...shareMetadata.alternates, types: { "application/json+oembed": buildOEmbedDiscoveryUrl("/share") } },
};

const buildCurrentShareArtifact = async () => {
  const { reportData, snapshot } = await loadWeeklyBriefSnapshot(undefined, { route: "/share" });
  const { assessment, treasury } = reportData;
  const degradedSourceRows = buildDegradedSourceRows(reportData.sourceHealth);
  /* The week as one document, built once from the persisted call: every text
     format on this page renders it, and the island the share rail reads is its
     artifact half. The area rows, the last week and the readings it carries are
     what the formats' five-area sections and score lines are made of. */
  const document = buildBriefDocument(briefSourceFromReportData(reportData), snapshot.weeklyCall, {
    title: "Whether Weekly Brief",
  });
  const actionStripItems = document.areaRows;
  const weeklyOperatorBrief = buildWeeklyOperatorBriefPlainText(buildWeeklyOperatorBriefPayload(document));
  /* One Slack text for the week: the post the picker offers is the one the
     meeting pack carries. The pack used to paste the Monday post's long form
     beside it, so the page offered two Slack texts with two different calls. */
  const slackPost = formatBriefArtifact(document, "slack", siteUrl);
  /*
   * The issue-tracker form was extracted from `exportBriefPanel.tsx` so it could
   * be tested, and then that panel was deleted — leaving a finished, tested
   * builder that nothing called and no reader could reach. This page is where
   * the formats live.
   */
  const issueTrackerBrief = buildIssueTrackerMarkdownBrief(document);
  /* The same five rows the plan page tabulates, so an area's rule and its
     lines read identically on both surfaces; each row's pause state says which
     side the note prints. */
  /* With the week's scores, so a row picks the pause line that holds this week
     (`selectPauseCondition`), as /operate does: without them it took the rule's first
     stored line on a 0-point tie, and Fundraising and New bets read "at the line" while
     funding pressure stood 14 points past their 76 (2026-11-18). */
  const areaRows = buildAreaRows(actionStripItems, { tightness: document.tightness, riskAppetite: document.riskAppetite });
  /* One citation for the week: the one the picker offers. The meeting pack and
     the email carried a second, the answer pages', with a different shape. */
  const citation = formatBriefArtifact(document, "citation", siteUrl);
  // The slide bullets rather than the board brief, which is the Slack brief
  // with the bullets appended: this pack used to paste the same block twice.
  const boardSlideBullets = buildBoardSlideBullets(document);
  // Monthly, against the prior month-end in the regime history, because that
  // is the cadence an investor letter compares itself on. The runway sentence
  // is composed in the browser: this page is cached and cannot read the cookie.
  const investorUpdate = buildInvestorUpdateSnippetParts(document, getMonthlyRegimeHistory());
  /* One sender to many companies, so every runway band rather than the reader's:
     the investor update above runs the other way. */
  const portfolioNote = buildPortfolioNote(document, areaRows);
  const privateWeek = buildPrivateArtifactWeek(document, areaRows, `${siteUrl}${MONTH_END_RECORD_CSV_PATH}`);
  const meetingPack = [
    "WEEKLY BRIEF",
    weeklyOperatorBrief,
    "",
    "SLACK POST",
    slackPost,
    "",
    "BOARD SLIDE",
    boardSlideBullets,
    "",
    "CITATION",
    citation,
  ].join("\n");

  return {
    /* The frozen record when there is a current one, so the assistant reads the
       week the reader is looking at even after next Monday's brief is out. */
    assistantLinks: buildAssistantLinks(
      document.provenance.permalink,
      treasury.record_date ? liveWeekLabel(treasury.record_date) : reportData.recordDateLabel,
    ),
    recordDate: treasury.record_date,
    recordDateLabel: reportData.recordDateLabel,
    fetchedAtLabel: reportData.fetchedAtLabel,
    assessment,
    /* The page's own reading of the week, in the report shell's intro: the
       condition word, the data date and the trust strip every reading route
       carries. /share was a bare stack of pastes above a footer; the shell makes
       the week it shares visible before the formats are. */
    trustStrip: buildTrustStripProps({
      recordDateLabel: reportData.recordDateLabel,
      isFallback: snapshot.isFallback,
      isHistorical: Boolean(reportData.historicalSelection),
      degradedSourceCount: degradedSourceRows.length,
      confidenceLabel: snapshot.homeBriefModel.confidenceLabel,
      assessment,
      scoringBasis: reportData.scoringBasis,
    }),
    trustTone: snapshot.homeBriefModel.decisionReadiness.tone,
    isFallback: snapshot.isFallback,
    degradedSourceRows,
    // The score lines the pastes below print, shown above the picker so the
    // reader sees what they are about to copy.
    scoreReferences: briefReadingLines(document),
    document,
    // The island the share rail reads: the document's artifact half.
    briefArtifact: briefArtifactOf(document),
    fullBrief: weeklyOperatorBrief,
    /* The brief, then where it came from and where it lives. This carried the
       answer pages' citation, a second one for the week; the picker's would
       print the do-now line as "Guidance" under the brief's own "Guidance", so
       the email closes with the document's source footer instead. */
    emailBrief: [
      "Whether: this week's guidance",
      "",
      weeklyOperatorBrief,
      "",
      formatSourceFooter(document.provenance),
      `Full brief: ${document.provenance.permalink}`,
    ].join("\n"),
    /* A mail client's new message, addressed to no one: the reader picks the
       peer. Short on purpose, because some clients cut or refuse a long mailto
       body; the full brief is one click away at the link. */
    emailComposeUrl: `mailto:?${new URLSearchParams({
      subject: `Whether: this week's guidance (${reportData.recordDateLabel})`,
      body: [
        document.call,
        ...(document.slots.pauseIf ? ["", `${DECISION_CONTRACT_LABELS.threshold.pauseIf}: ${document.slots.pauseIf}`] : []),
        "",
        `Full brief: ${document.provenance.permalink}`,
      ].join("\n"),
    })
      .toString()
      .replaceAll("+", "%20")}`,
    meetingPack,
    issueTrackerBrief,
    investorUpdate,
    portfolioNote,
    privateWeek,
    calendarDetails: [
      "Read this week's Whether guidance.",
      "",
      weeklyOperatorBrief,
      "",
      `Full brief: ${siteUrl}`,
    ].join("\n"),
  };
};

import { SubscribeForm } from "../components/SubscribeForm";

/**
 * The versions, by who they are for, the one each audience gets first at the top of its group. The share rail's four formats are built
 * here against the canonical site URL rather than in the browser against the
 * window's origin, so the brief link a reader pastes points at the brief and
 * not at a preview host, and the server can render the preview the page opens on.
 */
const buildShareOptions = (artifact: Awaited<ReturnType<typeof buildCurrentShareArtifact>>): ShareFormatOption[] => {
  const brief = (format: Parameters<typeof formatBriefArtifact>[1]) =>
    formatBriefArtifact(artifact.document, format, siteUrl);
  return [
    {
      id: "slack-post",
      audience: "team",
      label: "Slack post",
      hint: "The guidance and when each area pauses, in a short post people can skim.",
      kind: "text",
      withPicture: true,
      text: brief("slack"),
      copyLabel: "Copy Slack post",
      commitment: "copied_slack",
      preview: "chat",
    },
    {
      id: "full-brief",
      audience: "team",
      label: "Full brief",
      hint: "The whole week, with the rule and lines for every area.",
      kind: "text",
      text: artifact.fullBrief,
      copyLabel: "Copy full brief",
      commitment: "copied_slack",
      preview: "chat",
    },
    {
      id: "ticket-brief",
      audience: "team",
      label: "Ticket brief",
      hint: "The guidance in Markdown for a Jira or Linear ticket, or a wiki page.",
      kind: "text",
      text: artifact.issueTrackerBrief,
      copyLabel: "Copy ticket brief",
      commitment: "copied_brief",
    },
    {
      id: "team-note",
      audience: "team",
      label: "Why we paused",
      hint: "A note for a channel or a standup: what's paused, what's going ahead, and what has to change before you restart. Your cash figures aren't in it.",
      kind: "private",
      artifact: "team-note",
      week: artifact.privateWeek,
      copyLabel: "Copy team note",
    },
    {
      id: "email",
      audience: "leadership",
      label: "Email",
      hint: "The full brief with its source and permanent link, for a leadership note.",
      kind: "text",
      text: artifact.emailBrief,
      copyLabel: "Copy email",
      commitment: "copied_email",
      compose: { label: "Open an email draft", href: artifact.emailComposeUrl },
    },
    {
      id: "agenda",
      audience: "leadership",
      label: "Monday agenda",
      hint: "A three-minute Monday item for Notion, Docs or a meeting doc.",
      kind: "text",
      text: brief("agenda"),
      copyLabel: "Copy agenda",
      commitment: "copied_meeting",
      offersCalendar: true,
    },
    {
      id: "meeting-pack",
      audience: "leadership",
      label: "Meeting pack",
      hint: "The brief, the Slack post, the board slide's bullets and the citation, in one paste for a meeting doc.",
      kind: "text",
      text: artifact.meetingPack,
      copyLabel: "Copy meeting pack",
      commitment: "copied_meeting",
      offersCalendar: true,
    },
    {
      id: "board-slide",
      audience: "board",
      label: "Board slide",
      hint: "One slide with the guidance, when to pause, what would change conditions and both scores. You can edit every box.",
      kind: "slide",
    },
    {
      id: "slide-text",
      audience: "board",
      label: "Slide text",
      hint: "A Markdown callout for a deck, Notion or Docs.",
      kind: "text",
      text: brief("slide"),
      copyLabel: "Copy slide text",
      commitment: "copied_brief",
    },
    {
      id: "board-memo",
      audience: "board",
      label: "Memo with your figures",
      hint: "Conditions, your runway on the day of the meeting, what you've paused and the rules you're following.",
      kind: "private",
      artifact: "board-memo",
      week: artifact.privateWeek,
      copyLabel: "Copy board memo",
    },
    {
      id: "investor-update",
      audience: "investors",
      label: "Investor update",
      hint: "Two paragraphs for a monthly letter: conditions and how they've moved since the end of last month, then the guidance and what it means at your runway.",
      kind: "investor",
      parts: artifact.investorUpdate,
      copyLabel: "Copy investor update",
    },
    {
      id: "portfolio-note",
      audience: "portfolio",
      label: "Portfolio note",
      hint: "For investors and accelerators writing to the companies they back: each area's rule, what the week means at every runway band, and a link for each company to set its own lines.",
      kind: "text",
      text: artifact.portfolioNote,
      copyLabel: "Copy portfolio note",
      commitment: "copied_brief",
    },
    {
      id: "vendor-terms",
      audience: "vendors",
      label: "Contract terms",
      hint: "Terms that let you end or shrink a contract when funding pressure crosses the spending line. A lawyer should read them first.",
      kind: "private",
      artifact: "vendor-terms",
      week: artifact.privateWeek,
      copyLabel: "Copy terms",
    },
    ...SOCIAL_FORMATS.map(({ network, label, hint }): ShareFormatOption => {
      const text = formatSocialPost(artifact.document, network, siteUrl);
      return {
        id: `${network}-post`,
        audience: "public",
        label,
        hint,
        kind: "text",
        withPicture: true,
        text,
        copyLabel: `Copy ${label} text`,
        commitment: "copied_social",
        compose: { label: `Open in ${SOCIAL_NETWORK_NAMES[network]}`, href: buildSocialComposeUrl(network, text) },
      };
    }),
    {
      id: "citation",
      audience: "public",
      label: "Citation",
      hint: "A dated reference with a link to the permanent record.",
      kind: "text",
      text: brief("citation"),
      copyLabel: "Copy citation",
      commitment: "copied_brief",
    },
  ];
};

const SOCIAL_NETWORK_NAMES: Record<SocialNetwork, string> = { linkedin: "LinkedIn", x: "X", bluesky: "Bluesky" };

const SOCIAL_FORMATS: readonly { network: SocialNetwork; label: string; hint: string }[] = [
  {
    network: "linkedin",
    label: "LinkedIn post",
    hint: "For your own feed. Conditions and the guidance fit in the two lines LinkedIn shows before \"see more,\" followed by the pause line, each area's rule and the source.",
  },
  {
    network: "x",
    label: "X post",
    hint: "Fits in 280 characters with the link. If it's too long, we drop the pause line first, then cut the guidance to its first sentence.",
  },
  {
    network: "bluesky",
    label: "Bluesky post",
    hint: "Fits in 300 characters with the link, cut the same way as the X post.",
  },
];

const apiLink = utilityLinks.find((link) => link.href === "/api-docs");

export default async function SharePage() {
  const artifact = await buildCurrentShareArtifact();

  /* The same shell every reading route uses: the condition word, the data date
     and the trust strip over paper sheets. The page had its own bare intro and
     a single column of unboxed sections, so the week a reader was sharing was
     less visible here than on the brief it came from. */
  const weekLabel = artifact.recordDate ? liveWeekLabel(artifact.recordDate) : artifact.recordDateLabel;
  const shellModel: ReportShellModel = {
    status: {
      statusLabel: getRegimePublicLabel(artifact.assessment.regime),
      regime: artifact.assessment.regime,
      recordDateLabel: artifact.recordDateLabel,
      fetchedAtLabel: artifact.fetchedAtLabel,
    },
    page: {
      pageTitle: "Share this week's guidance",
      pageSummary:
        `The week of ${weekLabel}. Pick who it's for and you get a version that's ready to send. They all use the same pause and restart lines and name the source.`,
      sectionLinks: [
        { href: "#formats", label: "Who it's for" },
        { href: "#portfolio-studio", label: "Portfolio & white-label" },
        { href: "#embed", label: "On your site" },
        { href: "#share-elsewhere", label: "Assistants and feeds" },
        { href: "#share-subscribe", label: "Every Monday" },
      ],
    },
    trust: {
      trustStatusTone: artifact.trustTone,
      degradedSourceRows: artifact.degradedSourceRows,
      showOfflineBadge: artifact.isFallback,
      strip: artifact.trustStrip,
    },
    chrome: { sidebarVariant: "full" },
  };

  return (
    <>
      {/* The share rail's island: the global Share button reads it on this page too.
          Outside the shell: a script has no box, and the shell wraps each child in a
          paper row, which drew an empty sheet above the formats. */}
      <BriefArtifactScript artifact={artifact.briefArtifact} />

      <ReportShell model={shellModel}>
      <SharePageFormats
        scoreReferences={artifact.scoreReferences}
        options={buildShareOptions(artifact)}
        calendar={{
          title: `Whether Weekly Brief review — ${artifact.recordDate}`,
          details: artifact.calendarDetails,
          feedUrl: `${siteUrl}${CALENDAR_FEED_PATH}`,
        }}
      />

      {/* What is not a message to someone: a badge that updates itself, the same week for an
          assistant or a script, and drawings to keep. One sheet, three short blocks. */}
      <section aria-labelledby="share-more-heading" className="weather-panel weather-section-stack p-0">
        <h2 id="share-more-heading" className="type-section">Use it somewhere else</h2>
        <div className="weather-switch gap-x-10 gap-y-8 [--col-min:18rem]">
          {/* `/embed` redirects here and the API page's widget note points here. The snippet is
              shared with the API page; its options stay there. */}
          <section id="embed" aria-labelledby="share-embed-heading" className="space-y-3">
            <h3 id="share-embed-heading" className="text-fluid-base font-semibold text-slate-100">On your site</h3>
            <p className="text-fluid-sm leading-relaxed text-slate-300">
              A badge with this week&apos;s conditions that updates itself every Monday, for a dashboard, wiki or
              portfolio page. Paste these two lines where it should appear.
            </p>
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300">
              {embedSnippet}
            </pre>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <CopyTextButton label="Copy the embed" text={embedSnippet} targetId="embed" compact />
              <ActionLink href="/api-docs#embed" variant="inline">Stage and ticker options</ActionLink>
            </div>
          </section>
          <nav id="share-elsewhere" aria-labelledby="share-elsewhere-heading" className="space-y-3">
            <h3 id="share-elsewhere-heading" className="text-fluid-base font-semibold text-slate-100">With an assistant, a script or a feed reader</h3>
            <p className="text-fluid-sm leading-relaxed text-slate-300">
              Ask an assistant what this week means for your company:{" "}
              {artifact.assistantLinks.map((link, index) => (
                <Fragment key={link.name}>
                  {/* NBSP before the dot, so a wrap never opens a line on "· Perplexity". */}
                  {index > 0 ? "\u00A0· " : null}
                  <ActionLink href={link.href} variant="inline" target="_blank" rel="noreferrer">
                    {link.name}
                  </ActionLink>
                </Fragment>
              ))}
            </p>
            <ul className="space-y-3 text-fluid-sm">
              {apiLink ? (
                <li>
                  <ActionLink href={apiLink.href} variant="inline">{apiLink.label}</ActionLink>
                  <span className="ml-2 text-slate-400">{apiLink.description}</span>
                </li>
              ) : null}
              <li>
                {/* A file, not a page: the absolute address the feed autodiscovery
                    link in the layout's <head> names. */}
                <PlainActionLink href={`${siteUrl}/feed.xml`}>RSS</PlainActionLink>
                <span className="ml-2 text-slate-400">Each week&apos;s brief in a feed reader</span>
              </li>
            </ul>
          </nav>
          <section id="reusable-visuals" aria-labelledby="reusable-visuals-heading" className="space-y-3">
            <h3 id="reusable-visuals-heading" className="text-fluid-base font-semibold text-slate-100">In your own decks and docs</h3>
            <p className="text-fluid-sm leading-relaxed text-slate-300">
              Editable light and dark diagrams, charts and slide templates, with labeled placeholder values.
            </p>
            <p>
              {/* A static page of its own, so a plain anchor. */}
              <PlainActionLink href="/visual-assets/">Browse the visual library</PlainActionLink>
            </p>
          </section>
        </div>
      </section>

      <Fold
        id="portfolio-studio-fold"
        className="weather-panel px-5 py-4"
        summaryClassName="cursor-pointer select-none text-fluid-sm font-medium text-slate-300"
        summary={<span>White-label board packs &amp; portfolio triage</span>}
      >
        <div className="mt-4">
          <PortfolioWhiteLabelStudio
            week={{
              assessment: {
                regime: artifact.assessment.regime,
                scores: { tightness: artifact.assessment.scores.tightness, riskAppetite: artifact.assessment.scores.riskAppetite },
              },
              recordDate: artifact.recordDate,
            }}
          />
        </div>
      </Fold>

      <div id="share-subscribe">
        <SubscribeForm />
      </div>
      </ReportShell>
    </>
  );
}
