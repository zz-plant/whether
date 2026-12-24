"use client";

import { useState } from "react";
import type { ActivationCommitment } from "../../lib/activationFunnel";
import {
  formatInvestorUpdateSnippet,
  type InvestorUpdateSnippetParts,
} from "../../lib/export/investorUpdateSnippet";
import {
  describeVendorTerms,
  EMPTY_PRIVATE_ARTIFACT_INPUT,
  formatPrivateArtifact,
  type PrivateArtifactKind,
  type PrivateArtifactWeek,
} from "../../lib/export/privateArtifacts";
import { RUNWAY_BAND_OPTIONS } from "../../lib/report/company/operatorRunway";
import { BriefPreview } from "../components/briefFormatPicker";
import { ChatPreview } from "./chatPreview";
import { locationHashSource, useBrowserSource } from "../components/browserSource";
import { ClipboardActionRow } from "../components/clipboardActionRow";
import { ActionLink } from "../components/ui/actionLink";
import { LabeledSegmentedControl, SegmentedControl, type SegmentedOption } from "../components/ui/segmentedControl";
import { getClipboardUiState, useClipboardCopy } from "../components/useClipboardCopy";
import { useOperatorProfile } from "../components/useOperatorProfile";
import { useOperatorRunway } from "../components/useOperatorRunway";
import { CalendarReviewActions } from "../components/CalendarReviewActions";
import { Fold } from "../components/ui/fold";
import { PrivateArtifactFields } from "./privateArtifactFields";
import { BoardSlidePrimaryAction, BoardSlideVersion, BriefPicture } from "./shareFiles";

/**
 * Every version of the week on `/share`, behind one question: who is it for?
 *
 * The reader picks an audience and gets the one version that fits it, ready to
 * copy or download, with the other versions for that audience one press away.
 * Until 2026-12-22 the page opened on a list of thirteen formats in four groups,
 * so a reader had to know what a "ticket brief" or a "meeting pack" was before
 * they could tell which was theirs, and the board slide and the picture sat in a
 * section of their own below, away from the texts they are sent with. A phone got
 * the same list as a native select, so it saw one name and none of the choice.
 *
 * Files are versions too. The board's answer is a slide, not a text about one, so
 * `board-slide` is an option here; the picture goes beside the posts it is
 * attached to (`withPicture`).
 *
 * Before that the page stacked each format as its own section (DD-041). Five
 * formats left on 2026-11-03, each a cut of another. Every text is pinned word for
 * word in `tests/lib/export/briefFormatsPinned.test.ts`; retired hashes open the version that
 * carries what they named.
 *
 * Two Slack texts, on purpose: the short post (the share rail's Slack format,
 * the shape a channel skims) and the full brief (the weekly operator brief, for
 * a channel that wants every area). Each is drawn once.
 *
 * The selection is the URL hash, so a link can open the page on a version
 * (`/share#investor-update`) and the page's old section anchors still land.
 */
const SHARE_AUDIENCES = [
  { key: "team", label: "Your team", sublabel: "Slack post, brief, ticket or a note" },
  { key: "leadership", label: "Your leadership", sublabel: "Email, Monday agenda or meeting pack" },
  { key: "board", label: "Your board", sublabel: "A slide, or a memo with your figures" },
  { key: "investors", label: "Your investors", sublabel: "Two paragraphs for your update" },
  { key: "portfolio", label: "Your portfolio", sublabel: "One note to every company you back" },
  { key: "vendors", label: "Your vendors", sublabel: "Terms that let you out if money gets tight" },
  { key: "public", label: "The public", sublabel: "LinkedIn, X, Bluesky or a citation" },
] as const satisfies readonly SegmentedOption<string>[];

/** At most four keys across, so seven fill two rows, with the last one two wide. */
const AUDIENCE_KEYS_CLASS =
  "[&_.weather-segment-option]:text-fluid-sm [grid-template-columns:repeat(auto-fit,minmax(max(8rem,20%+1px),1fr))]! [&>*:last-child]:col-span-2";

type ShareAudience = (typeof SHARE_AUDIENCES)[number]["key"];

type ShareFormatBase = {
  id: string;
  label: string;
  /** What the reader is about to send, in the place they will send it. */
  hint: string;
  audience: ShareAudience;
};

export type ShareFormatOption = ShareFormatBase &
  (
    | {
        kind: "text";
        text: string;
        copyLabel: string;
        commitment: ActivationCommitment;
        offersCalendar?: boolean;
        /**
         * The destination's own composer with the text filled in: a network's
         * post intent, or a mail client's new message. A plain link; the reader
         * still presses send there.
         */
        compose?: { label: string; href: string };
        /**
         * "chat" draws the text as the channel will (bold, quote bars, links)
         * for the formats posted into Slack. Every other format previews as the
         * text itself, because there the text is the artifact: a Markdown
         * agenda, a ticket, an email.
         */
        preview?: "chat";
        /** The week's picture sits beside it: a post is sent with one, a ticket is not. */
        withPicture?: boolean;
      }
    /** Composed in the browser: its last paragraph reads the reader's runway band, and the page is cached. */
    | { kind: "investor"; parts: InvestorUpdateSnippetParts; copyLabel: string }
    /** Written around the reader's own figures, in the browser and nowhere else. */
    | { kind: "private"; artifact: PrivateArtifactKind; week: PrivateArtifactWeek; copyLabel: string }
    /** A file, not a text: drawn and offered for download by `BoardSlideVersion`. */
    | { kind: "slide" }
  );

/** Anchors that name no version any more, so an old link opens the one that carries what they named. */
const LEGACY_HASHES: Readonly<Record<string, string>> = {
  "meeting-slack": "slack-post",
  "tickets-kanban": "ticket-brief",
  standup: "slack-post",
  "meeting-snippet": "agenda",
  "work-item-tags": "ticket-brief",
  "pull-policies": "ticket-brief",
  "role-memos": "email",
  /* The files' own section until 2026-12-22. Every link to it was named "Board slide". */
  "image-artifacts": "board-slide",
};

/** The version a hash names, or none: `#embed` and the page's other sections name no version. */
const formatNamedBy = (options: readonly ShareFormatOption[], hash: string): ShareFormatOption | undefined =>
  options.find((option) => option.id === (LEGACY_HASHES[hash] ?? hash));

export function SharePageFormats({
  scoreReferences = [],
  options,
  calendar,
}: {
  /** Each score with its line, distance and last week, from `formatScoreReference`; the on-screen reference for every paste. */
  scoreReferences?: string[];
  options: readonly ShareFormatOption[];
  calendar: { title: string; details: string; feedUrl: string };
}) {
  const hash = useBrowserSource(locationHashSource);
  const named = formatNamedBy(options, hash);
  /* The last version the address named. A jump to `#embed` moves the hash off it, and
     the page used to fall back to the Slack post under the reader. */
  const [lastNamed, setLastNamed] = useState<string | null>(null);
  if (named && named.id !== lastNamed) setLastNamed(named.id);
  const selected = named ?? options.find((option) => option.id === lastNamed) ?? options[0];
  const { runwayBand, setRunwayBand } = useOperatorRunway();
  const { profile, setProfileField } = useOperatorProfile();
  /* Kept for the visit, so switching from the memo to the team note keeps the lists. */
  const [privateInput, setPrivateInput] = useState(EMPTY_PRIVATE_ARTIFACT_INPUT);
  const { status, error, activeTarget, copiedTarget, copyToClipboard } = useClipboardCopy({
    commitment: (target) => {
      const option = options.find((candidate) => candidate.id === target);
      return option?.kind === "text" ? option.commitment : "copied_brief";
    },
  });

  if (!selected) return null;

  const select = (id: string) => {
    /* replaceState, not a hash assignment: switching versions is not a page the
       back button should step through, and an assigned hash scrolls to any
       element that happens to carry the id. */
    window.history.replaceState(null, "", `#${id}`);
    locationHashSource.refresh();
  };

  /* On a phone the second lines go: six two-line keys pushed the copy button off the first
     screen, and the versions they name are the row right under them. */
  const audiences = SHARE_AUDIENCES.filter(({ key }) => options.some((option) => option.audience === key)).map(
    ({ key, label, sublabel }) => ({ key, label, sublabel: <span className="max-sm:hidden">{sublabel}</span> }),
  );
  const versions = options.filter((option) => option.audience === selected.audience);
  const audienceLabel = SHARE_AUDIENCES.find(({ key }) => key === selected.audience)?.label ?? "";

  const text =
    selected.kind === "text"
      ? selected.text
      : selected.kind === "investor"
        ? formatInvestorUpdateSnippet(selected.parts, runwayBand)
        : selected.kind === "private"
          ? formatPrivateArtifact(selected.artifact, { week: selected.week, input: privateInput, profile, now: new Date() })
          : "";
  const vendorNotes = selected.kind === "private" && selected.artifact === "vendor-terms"
    ? describeVendorTerms(selected.week, privateInput, new Date())
    : [];
  const hint =
    selected.kind === "investor" && !runwayBand
      ? `${selected.hint} Pick your runway band below to add what it means for your cash.`
      : selected.hint;
  const compose = selected.kind === "text" ? selected.compose : undefined;

  const preview =
    selected.kind === "slide" ? (
      <BoardSlideVersion />
    ) : selected.kind === "text" && selected.preview === "chat" ? (
      <ChatPreview label={selected.label} text={text} />
    ) : (
      <BriefPreview label={selected.label} text={text} />
    );

  return (
    <section id="formats" className="weather-panel weather-section-stack relative p-0" aria-labelledby="copy-call-heading">
      {/* Where a link to a version lands: the question, its answer pressed, and the version
          under it. Plain anchors, so the browser's own jump does it before any script runs; a
          pixel tall, because `AnchorFeedback` waits for a target to have height. */}
      <div className="contents">
        {[...options.map((option) => option.id), ...Object.keys(LEGACY_HASHES)].map((id) => (
          <span key={id} id={id} className="absolute top-0 h-px" />
        ))}
      </div>
      <h2 id="copy-call-heading" className="type-section">Who is it for?</h2>
      <SegmentedControl
        ariaLabel="Who is it for?"
        layout="choices"
        className={AUDIENCE_KEYS_CLASS}
        options={audiences}
        value={selected.audience}
        onSelect={(audience) => {
          const first = options.find((option) => option.audience === audience);
          if (first) select(first.id);
        }}
      />

      <div className="min-w-0 space-y-4" data-share-format={selected.id}>
        {versions.length > 1 ? (
          <LabeledSegmentedControl
            label="As"
            ariaLabel={`Versions for ${audienceLabel.toLowerCase()}`}
            options={versions.map((option) => ({ key: option.id, label: option.label }))}
            value={selected.id}
            onSelect={select}
          />
        ) : null}

        {/* The action before the words about it on a phone, so it is on the first screen. The
            button already names the version there. */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-72 space-y-1 max-sm:order-last">
            <h3 className="text-fluid-base font-semibold text-slate-100 max-sm:sr-only">{selected.label}</h3>
            <p className="max-w-3xl text-fluid-sm leading-relaxed text-slate-400">{hint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selected.kind === "slide" ? (
              <BoardSlidePrimaryAction />
            ) : (
              <ClipboardActionRow
                label={selected.copyLabel}
                state={getClipboardUiState(selected.id, { status, error, activeTarget, copiedTarget })}
                onClick={() => void copyToClipboard(text, selected.id)}
                buttonLabels={{ error: "Copy failed" }}
                buttonVariant="primary"
              />
            )}
            {compose ? (
              <ActionLink href={compose.href} variant="ghost" target="_blank" rel="noreferrer">
                {compose.label}
              </ActionLink>
            ) : null}
          </div>
        </div>
        {selected.kind === "investor" ? (
          /* The site's segmented control, on the runway scale (§XXVI), with nothing chosen
             until the reader picks: the update leaves out what a band means for their cash
             until then. These were `aria-pressed` toggles, so a screen reader heard four
             buttons rather than one choice; a press on the chosen band still clears it. */
          <div data-share-runway-picker="">
            <LabeledSegmentedControl
              label="Runway"
              labelClassName="text-slate-400"
              ariaLabel="Runway band for investor update"
              options={RUNWAY_BAND_OPTIONS.map((option) => ({ key: option.key, label: option.label }))}
              value={runwayBand ?? undefined}
              onSelect={setRunwayBand}
              onClear={() => setRunwayBand(null)}
              ordinal
            />
          </div>
        ) : null}
        {selected.kind === "private" ? (
          <PrivateArtifactFields
            artifact={selected.artifact}
            input={privateInput}
            onInput={(change) => setPrivateInput((current) => ({ ...current, ...change }))}
            profile={profile}
            onProfile={setProfileField}
          />
        ) : null}
        {vendorNotes.map((note) => <p key={note} className="max-w-3xl text-fluid-sm leading-relaxed text-slate-300">{note}</p>)}
        {error ? (
          <p className="text-xs text-amber-200">Clipboard access failed. Select the preview text and copy it manually.</p>
        ) : null}
        {selected.kind === "text" && selected.withPicture ? (
          <div className="weather-sidebar gap-6 [--aside:20rem] [--main-min:55%]">
            <div>{preview}</div>
            <BriefPicture />
          </div>
        ) : (
          preview
        )}
        {selected.kind === "text" && selected.offersCalendar ? (
          <CalendarReviewActions title={calendar.title} details={calendar.details} feedUrl={calendar.feedUrl} />
        ) : null}
        {scoreReferences.length > 0 ? (
          <Fold summaryClassName="w-fit text-fluid-sm font-medium text-slate-300" summary="This week's scores">
            <ul className="max-w-3xl space-y-1.5 border-l-2 border-[color:var(--border-subtle)] pl-3 text-fluid-sm leading-5 tabular-nums text-slate-300">
              {scoreReferences.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </Fold>
        ) : null}
      </div>
    </section>
  );
}
