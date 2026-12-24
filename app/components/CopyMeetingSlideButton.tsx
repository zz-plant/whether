"use client";

import { useCallback } from "react";
import { ClipboardActionRow } from "./clipboardActionRow";
import { CopyIcon, CheckIcon } from "./uiIcons";
import { formatMeetingSlideHtml, formatMeetingSlideMarkdown } from "../../lib/export/meetingSlideExport";
import { briefArtifactToSlidePayload } from "../../lib/report/brief/briefArtifact";
import { useBriefArtifact } from "./useBriefArtifact";
import { useClipboardCopy } from "./useClipboardCopy";

interface CopyMeetingSlideButtonProps {
  className?: string;
}

/**
 * Reads the published brief island rather than taking a payload prop.
 *
 * `DecisionHero` used to assemble a `MeetingSlidePayload` inline at the call
 * site — twelve lines of literal, with its own fallback strings for the pause
 * and reversal copy. That made the hero a second place where the artifact was
 * defined, beside the route that publishes it, and the two could disagree
 * without anything noticing. One artifact, one adapter.
 */
export function CopyMeetingSlideButton({
  className = "",
}: CopyMeetingSlideButtonProps) {
  const artifact = useBriefArtifact();
  /* The rich copy first, then plain text, through the shared hook since
     2026-12-16: it writes one `ClipboardItem` with the HTML and the markdown and
     falls back to the markdown alone. "Slide copied" shows, and "copied_meeting"
     is reported, only after a write resolved (the hook reports a commitment on
     its success path alone). A refused write used to leave the button at rest
     with nothing said; it now says "Copy failed", as Copy Brief beside it does. */
  const { status, copyToClipboard } = useClipboardCopy({ commitment: "copied_meeting", resetDelay: 2500 });

  const handleCopy = useCallback(async () => {
    if (!artifact) return;
    const payload = briefArtifactToSlidePayload(artifact, window.location.origin);
    await copyToClipboard({ text: formatMeetingSlideMarkdown(payload), html: formatMeetingSlideHtml(payload) }, "slide");
  }, [artifact, copyToClipboard]);

  /* The shared row, so this and "Copy Brief" beside it are one control drawn
     twice. It used to carry its own slate-and-shadow class chain, the second
     of three button styles in the hero's action row. */
  return (
    <ClipboardActionRow
      compact
      className={className}
      label="Copy as a slide"
      state={status}
      onClick={() => void handleCopy()}
      leadingIcon={<CopyIcon className="size-4 text-slate-400" />}
      stateIcons={{ copied: <CheckIcon className="size-4 text-emerald-400" /> }}
      buttonLabels={{
        /* The write resolves in a frame; the label holds still through it, as before. */
        copying: "Copy as a slide",
        copied: <span className="text-emerald-300">Slide copied</span>,
        error: <span className="text-amber-300">Copy failed</span>,
      }}
      buttonProps={{
        title: "Copy this week's guidance as one slide, formatted for Notion, Keynote or Google Slides",
      }}
    />
  );
}
