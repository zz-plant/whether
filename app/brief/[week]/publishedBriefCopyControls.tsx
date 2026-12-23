"use client";

import { useState } from "react";
import { ClipboardActionRow } from "../../components/clipboardActionRow";
import {
  getClipboardUiState,
  isClipboardTargetDisabled,
  useClipboardCopy,
} from "../../components/useClipboardCopy";
import { CopyIcon } from "../../components/uiIcons";
import { PlainActionLink } from "../../components/ui/actionLink";
import { SegmentedControl, type SegmentedOption } from "../../components/ui/segmentedControl";
import { ChatPreview } from "../../share/chatPreview";

type PublishedBriefCopyControlsProps = {
  /** The week as every surface names it, by its Monday. */
  weekLabel: string;
  slackUpdate: string;
  emailUpdate: string;
  boardUpdate: string;
  permanentUrl: string;
  slidePptxUrl?: string;
};

type ActiveFormat = "slack" | "email" | "board";

const FORMAT_OPTIONS: readonly SegmentedOption<ActiveFormat>[] = [
  { key: "slack", label: "Slack" },
  { key: "email", label: "Email" },
  { key: "board", label: "Board memo" },
];

export function PublishedBriefCopyControls({
  weekLabel,
  slackUpdate,
  emailUpdate,
  boardUpdate,
  permanentUrl,
  slidePptxUrl,
}: PublishedBriefCopyControlsProps) {
  const [activeFormat, setActiveFormat] = useState<ActiveFormat>("slack");
  /* The preview opens at a few lines: the copy button is the action, the
     preview is a check on what it copies. At full height it filled the first
     screen of the page every shared link lands on. */
  const [previewOpen, setPreviewOpen] = useState(false);
  const { status, error, activeTarget, copiedTarget, copyToClipboard } = useClipboardCopy({
    commitment: (target) =>
      target === "Slack update"
        ? "copied_slack"
        : target === "Email update"
          ? "copied_email"
          : "copied_brief",
  });

  const activeText =
    activeFormat === "slack"
      ? slackUpdate
      : activeFormat === "email"
        ? emailUpdate
        : boardUpdate;

  /* The clipboard target and the funnel's key, not display copy: the button and the
     preview label below say the format in sentence case. */
  const formatLabel =
    activeFormat === "slack"
      ? "Slack update"
      : activeFormat === "email"
        ? "Email update"
        : "Board memo";

  /* "Copy Email update" and "Copy Board memo" capitalised mid-sentence, and the
     preview read "Email preview" over the board memo (2026-11-10). */
  const copyLabel =
    activeFormat === "slack"
      ? "Copy Slack update"
      : activeFormat === "email"
        ? "Copy email update"
        : "Copy board memo";
  const previewLabel =
    activeFormat === "slack"
      ? "Slack preview"
      : activeFormat === "email"
        ? "Email preview"
        : "Board memo preview";

  /* The hook's error is not per target, so the failure shows on the button that
     was pressed, with the way to get the text without the clipboard. */
  const [lastTarget, setLastTarget] = useState<string | null>(null);

  const clipboardState = (target: string) =>
    getClipboardUiState(target, { status, error, activeTarget, copiedTarget }, { includeError: lastTarget === target });

  const isCopyDisabled = (target: string) =>
    isClipboardTargetDisabled(target, { status, activeTarget });

  const handleCopy = async (text: string, label: string) => {
    if (status === "copying") return;
    setLastTarget(label);
    await copyToClipboard(text, label);
  };

  return (
    <section data-print-hide className="weather-panel space-y-4 px-6 max-sm:px-0 py-6" aria-labelledby="share-brief-title">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h2 id="share-brief-title" className="type-section">
            Share the week of {weekLabel}
          </h2>
          <p className="text-xs text-slate-400">
            Copy this week&apos;s guidance into Slack, an email or a board memo. Each one has this week&apos;s date on it.
          </p>
        </div>
        {/* The one segmented control, rather than three hand-drawn buttons in
            the old sky, emerald and purple: colour was doing a selection's work,
            and the three hues were not a system. */}
        <SegmentedControl<ActiveFormat>
          ariaLabel="Copy format"
          options={FORMAT_OPTIONS}
          value={activeFormat}
          onSelect={setActiveFormat}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <ClipboardActionRow
          label={
            <span className="inline-flex items-center gap-1.5">
              <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {copyLabel}
            </span>
          }
          state={clipboardState(formatLabel)}
          disabled={isCopyDisabled(formatLabel)}
          onClick={() => void handleCopy(activeText, formatLabel)}
          buttonLabels={{ error: "Copy failed: select the preview text" }}
          buttonVariant="primary"
        />
        <ClipboardActionRow
          label={
            <span className="inline-flex items-center gap-1.5">
              <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Copy permanent link
            </span>
          }
          state={clipboardState("Permanent link")}
          disabled={isCopyDisabled("Permanent link")}
          onClick={() => void handleCopy(permanentUrl, "Permanent link")}
          buttonLabels={{ error: "Copy failed: use the address bar" }}
          buttonVariant="pill"
        />
        {slidePptxUrl ? (
          /* The pill beside the copy buttons it sits with. It carried `weather-button-pill`,
             a class no stylesheet defines, so the download drew as bare text (2026-11-06). */
          <PlainActionLink href={slidePptxUrl} variant="pill" download>
            Download board slide (.pptx)
          </PlainActionLink>
        ) : null}
      </div>

      <div className="space-y-2">
        {/* The format alone (2026-10-09): the heading above names the week and
            the line under it says the copies are date-pinned. */}
        <p className="text-xs text-slate-400">{previewLabel}</p>
        {/* Drawn as the destination will (2026-12-02), not as a raw monospace
            block: the Slack update gets the chat frame `/share` uses, and the
            email and board memo read as prose on paper. The old `<pre>` made
            every format look like source code and carried the site's old sky,
            emerald and purple through its tabs. */}
        {activeFormat === "slack" ? (
          <ChatPreview label="Slack update" text={activeText} />
        ) : (
          <>
            <div className="relative">
              <div className="overflow-hidden rounded-md border border-[color:var(--border-subtle)] bg-[var(--bg-nested)]">
                <p className="border-b border-[color:var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-1.5 text-fluid-nano font-medium text-slate-400">
                  {previewLabel}
                </p>
                <div
                  id="published-brief-preview"
                  className={`${previewOpen ? "max-h-96 overflow-auto overscroll-contain" : "max-h-56 overflow-hidden"} whitespace-pre-wrap break-words p-4 text-sm leading-6 text-slate-300`}
                >
                  {activeText}
                </div>
              </div>
              {previewOpen ? null : (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-px bottom-px h-12 rounded-b-md bg-gradient-to-t from-[color:var(--bg-nested)] to-transparent"
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen((open) => !open)}
              aria-expanded={previewOpen}
              aria-controls="published-brief-preview"
              className="weather-focus-ring inline-flex min-h-11 items-center text-xs font-semibold text-sky-300 hover:text-sky-200"
            >
              {previewOpen ? "Show less" : "Show the whole preview"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
