"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Copy } from "../../../packages/ui/src/icons";
import { useClipboardCopy } from "../useClipboardCopy";

type CopyMenuItem = {
  label: string;
  value: string;
  hint?: string;
};

/**
 * One "Copy as" menu for the formats an agent-era reader expects from any output:
 * Markdown, JSON, CSV, citation and a shareable link. Uses the shared clipboard
 * hook, closes on Escape or outside press, and announces the copied format.
 */
export function CopyMenu({
  items,
  label = "Copy as",
  compact = false,
  className = "",
}: {
  items: readonly CopyMenuItem[];
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  const menuId = `copy-menu-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { copyToClipboard, error } = useClipboardCopy({ commitment: null });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapperRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const copy = async (item: CopyMenuItem) => {
    const ok = await copyToClipboard(item.value, item.label);
    setCopied(ok ? item.label : null);
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className={`relative inline-flex ${className}`.trim()}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className={`weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center gap-1.5 font-semibold ${
          compact ? "px-2 py-1 text-fluid-nano" : "px-3 py-2 text-fluid-sm"
        }`}
      >
        {copied ? <Check aria-hidden="true" size={16} /> : <Copy aria-hidden="true" size={16} />}
        {copied ? `Copied ${copied}` : label}
        <ChevronDown aria-hidden="true" size={14} />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute left-0 top-full z-[var(--z-menu)] mt-2 w-64 max-w-[min(16rem,calc(100vw-2rem))] rounded-lg border border-[color:var(--border-default)] bg-[var(--bg-raised)] p-1 shadow-xl sm:left-auto sm:right-0"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => void copy(item)}
              className="weather-focus-ring block w-full rounded-md px-3 py-2 text-left text-fluid-sm text-slate-200 hover:bg-[var(--bg-nested-light)]"
            >
              <span className="block font-semibold">{item.label}</span>
              {item.hint ? <span className="block text-fluid-nano text-slate-400">{item.hint}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      <output aria-live="polite" className="sr-only">
        {error ? "Copy failed" : copied ? `Copied ${copied}` : ""}
      </output>
    </div>
  );
}
