"use client";

import type { ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { CloseIcon } from "./icons";
import { CLOSE_CONTROL_CLASS } from "./closeControl";
import { cn } from "./cn";

/**
 * The panel that slides in at the right, below the header: the share rail (⇧S) and the
 * time machine. Both built the same Base UI dialog by hand — the same backdrop, the same
 * `weather-slide-panel` entrance, the same header of an eyebrow title and the site's close
 * key — and differed only in where the panel sits on a phone.
 *
 * It is a modal dialog, so Base UI supplies the behaviour §II asks for: focus moves in and
 * is trapped, Escape and a press on the backdrop close it, and focus returns to what had it
 * before the panel opened. The panel is mounted while open (its owner renders it or not), so
 * the root is always open and every way of closing it calls `onClose`.
 *
 * - `corner` (default): a card under the header's right end at every width (the time machine).
 * - `sheet`: a sheet from the foot of the screen on a phone, the corner card from `sm`
 *   (the share rail, which carries more than a phone screen holds above the fold).
 *
 * Either one scrolls inside itself when it is taller than the window, and holds that scroll
 * (§VI overscroll containment).
 */
type SlidePanelPlacement = "corner" | "sheet";

const PANEL_BASE =
  "weather-slide-panel fixed right-0 z-[var(--z-modal)] overflow-y-auto overscroll-contain border border-[color:var(--border-strong)] bg-[color:var(--bg-panel)] p-4 shadow-xl";

const PANEL_PLACEMENT: Record<SlidePanelPlacement, string> = {
  corner: "top-0 mt-14 mr-2 max-h-[calc(100dvh-4.5rem)] w-[calc(100vw-1.5rem)] rounded-lg sm:mr-4 sm:w-[20rem]",
  sheet:
    "bottom-0 w-full max-h-[calc(100dvh-4rem)] rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:top-0 sm:bottom-auto sm:mt-14 sm:mr-4 sm:w-[22rem] sm:rounded-lg",
};

export const SLIDE_PANEL_BACKDROP_CLASS = "fixed inset-0 z-[var(--z-overlay)] bg-black/40";
export const OVERLAY_BACKDROP_CLASS = "fixed inset-0 z-[var(--z-overlay)] bg-black/50 backdrop-blur-sm";

export const slidePanelClassName = (placement: SlidePanelPlacement = "corner") =>
  `${PANEL_BASE} ${PANEL_PLACEMENT[placement]}`;

export function SlidePanel({
  title,
  ariaLabel,
  closeLabel = "Close",
  onClose,
  placement = "corner",
  className,
  children,
}: {
  /** The eyebrow at the head of the panel. */
  title: ReactNode;
  /** The dialog's accessible name, which may say more than the eyebrow ("Share this page"). */
  ariaLabel: string;
  /** The close key's accessible name. */
  closeLabel?: string;
  onClose: () => void;
  placement?: SlidePanelPlacement;
  /** Layout additions on the panel; its frame, ground and position are the placement's. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={SLIDE_PANEL_BACKDROP_CLASS} />
        <Dialog.Popup
          className={className ? cn(slidePanelClassName(placement), className) : slidePanelClassName(placement)}
          aria-label={ariaLabel}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="type-eyebrow text-slate-300">{title}</h2>
            <Dialog.Close className={CLOSE_CONTROL_CLASS} aria-label={closeLabel}>
              <CloseIcon />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
