"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { AskWhether } from "./AskWhether";

const OPEN_ASK_EVENT = "whether-open-ask";

/** The global "Ask the brief" dialog, opened from the command palette or any page. */
export function GlobalAsk() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handle = () => setOpen(true);
    document.addEventListener(OPEN_ASK_EVENT, handle);
    return () => document.removeEventListener(OPEN_ASK_EVENT, handle);
  }, []);

  if (!open) return null;

  return (
    <Dialog open onOpenChange={(nextOpen) => { if (!nextOpen) setOpen(false); }}>
      <DialogContent className="max-h-[85dvh] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto p-4 sm:max-w-2xl">
        <DialogTitle className="sr-only">Ask the brief</DialogTitle>
        <AskWhether id="ask-dialog" />
      </DialogContent>
    </Dialog>
  );
}

export const openAsk = () => {
  document.dispatchEvent(new CustomEvent(OPEN_ASK_EVENT));
};
