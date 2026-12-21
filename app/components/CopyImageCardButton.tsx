"use client";

import { useCallback, useRef, useState } from "react";
import { ClipboardActionRow } from "./clipboardActionRow";
import { trackActivationEvent } from "../../lib/activationFunnel";
import type { BriefImageLayout, BriefImageTheme } from "../../lib/image/briefImageTemplate";
import { buildImageBriefApiPath } from "../../lib/report/imageBriefSearchParams";
import { CheckIcon, CopyIcon, SpinnerIcon } from "./uiIcons";
import { useBriefArtifact } from "./useBriefArtifact";
import { writeClipboard } from "./useClipboardCopy";
import { shareNatively } from "./nativeShare";
import { loadWarmBlob } from "./assetWarmup";

interface CopyImageCardButtonProps {
  className?: string;
  layout?: BriefImageLayout;
  theme?: BriefImageTheme;
}

type Outcome = "copied" | "shared" | "saved";

/**
 * The brief card (`/api/image/brief`, the PNG `/share` lists) onto the clipboard,
 * for a thread or a chat that will not render the slide's SVG.
 *
 * The image is built from the address at click time, like the sticky strip's
 * link, so the card carries the cadence and company context on screen rather
 * than the default reading.
 *
 * The `ClipboardItem` takes the fetch as a promise instead of an awaited blob.
 * Safari only allows a clipboard write inside the click that asked for it, and
 * awaiting the render first spends that permission, so the write was refused
 * on every Safari click. Where the write is refused anyway, the card is saved
 * as a file and the button says "Saved", not "Copied", because "Copied" is
 * shown only after a write resolved (docs/decisions/feature-log/01-product-surfaces.md 1.1.10).
 */
const isBriefImageLayout = (value: string | undefined): value is BriefImageLayout =>
  value === "standard" || value === "landscape" || value === "square" || value === "portrait";

const isBriefImageTheme = (value: string | undefined): value is BriefImageTheme =>
  value === "dark" || value === "light";

export function CopyImageCardButton({
  className = "",
  layout,
  theme,
}: CopyImageCardButtonProps) {
  const artifact = useBriefArtifact();
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "error">("idle");
  const [outcome, setOutcome] = useState<Outcome>("copied");
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const settle = useCallback((next: "idle" | "copied" | "error", resetAfterMs: number) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setCopyState(next);
    timeoutRef.current = setTimeout(() => setCopyState("idle"), resetAfterMs);
  }, []);

  const currentImagePath = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    const hostSection = document.getElementById("image-artifacts");
    const rawLayout = hostSection?.dataset.shareCardLayout;
    const rawTheme = hostSection?.dataset.shareCardTheme;
    const activeLayout = layout ?? (isBriefImageLayout(rawLayout) ? rawLayout : undefined);
    const activeTheme = theme ?? (isBriefImageTheme(rawTheme) ? rawTheme : undefined);
    if (activeLayout && activeLayout !== "standard") params.set("layout", activeLayout);
    if (activeTheme) {
      params.set("theme", activeTheme);
    } else if (!params.has("theme") && document.documentElement.dataset.theme === "light") {
      params.set("theme", "light");
    }
    return buildImageBriefApiPath(params);
  }, [layout, theme]);

  const warmImage = useCallback(() => {
    void loadWarmBlob(currentImagePath()).catch(() => undefined);
  }, [currentImagePath]);

  const handleCopy = useCallback(async () => {
    setCopyState("copying");
    const imagePath = currentImagePath();
    const render = loadWarmBlob(imagePath);

    const saveImage = (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const dateTag = artifact?.recordDate ?? "weekly";
      link.download = `whether-brief-${dateTag}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    };

    /* Hand the card to the operating system's share sheet where the platform
       supports sharing files (2026-10-22): the same PNG goes to Slack, iMessage
       or the Files app without a clipboard detour. Transient activation can
       expire while the image renders, and a share that is refused falls through
       to the download, so the click always produces the card. A dismissed sheet
       is the reader changing their mind (2026-12-16): the button goes back to
       rest, with no download and no reported copy. Until then a dismissal saved
       the file and counted as a commitment. */
    try {
      /* The shared clipboard write, given the render as a promise. */
      if ((await writeClipboard({ items: { "image/png": render } })).ok) {
        setOutcome("copied");
      } else {
        const blob = await render;
        const dateTag = artifact?.recordDate ?? "weekly";
        const file = new File([blob], `whether-brief-${dateTag}.png`, { type: "image/png" });
        const shared = await shareNatively({ files: [file], title: "This week's guidance" });
        if (shared === "cancelled") {
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
          setCopyState("idle");
          return;
        }
        if (shared === "shared") {
          setOutcome("shared");
        } else {
          saveImage(blob);
          setOutcome("saved");
        }
      }
    } catch {
      settle("error", 3000);
      return;
    }

    trackActivationEvent({ step: "committed", path: window.location.pathname, commitment: "copied_brief" });
    settle("copied", 2500);
  }, [artifact, currentImagePath, settle]);

  return (
    <ClipboardActionRow
      compact
      className={className}
      label="Copy image"
      state={copyState}
      onClick={() => void handleCopy()}
      leadingIcon={<CopyIcon className="size-4 text-slate-400" />}
      stateIcons={{
        copying: <SpinnerIcon className="size-4 text-slate-400" />,
        copied: <CheckIcon className="size-4 text-emerald-400" />,
      }}
      buttonLabels={{
        copying: <span className="text-slate-300">Rendering image…</span>,
        copied: (
          <span className="text-emerald-300">
            {outcome === "saved" ? "Image saved" : outcome === "shared" ? "Image shared" : "Image copied"}
          </span>
        ),
        /* The only way here is the render failing: a refused clipboard write
           falls through to the share sheet, then to a download. */
        error: <span className="text-rose-400">Image did not render</span>,
      }}
      buttonProps={{
        title: "Copy this week's guidance as a 1200×800 PNG, to paste into Slack, a thread or a doc",
        onPointerEnter: warmImage,
        onPointerDown: warmImage,
        onFocus: warmImage,
      }}
    />
  );
}
