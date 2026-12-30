"use client";

import { useId, useState, type ChangeEvent } from "react";
import { STORAGE_KEYS } from "../../lib/storage/keys";

/** What a tab counts for itself is no use on another device. */
const TAB_KEYS: readonly string[] = [STORAGE_KEYS.landing, STORAGE_KEYS.operatorWorkflowLastPath, STORAGE_KEYS.scriptReloads];
const TRANSFER_KEYS: readonly string[] = Object.values(STORAGE_KEYS).filter((key) => !TAB_KEYS.includes(key));

type KeyStore = Pick<Storage, "length" | "key" | "removeItem">;

/**
 * Removes everything this site saved here: every storage key, listed or not, and the stage, runway
 * and decision cookies (2026-12-30). It went by the list alone, which had none of the cookies, the
 * watched decisions or the draft lines. A choice to turn measurement off stays, because losing it
 * would switch measurement back on unasked, and so do the tab's landing marks, or this tab's visit
 * would be counted twice.
 */
export const clearSavedData = (page: { localStorage: KeyStore; sessionStorage: KeyStore; document: Pick<Document, "cookie"> }) => {
  const stays = (key: string) =>
    key === STORAGE_KEYS.measurementOff || key === STORAGE_KEYS.landing || key.startsWith("whether.content-measurement.");
  for (const area of ["localStorage", "sessionStorage"] as const) {
    try {
      const store = page[area];
      const keys = Array.from({ length: store.length }, (_, index) => store.key(index));
      for (const key of keys) if (key !== null && !stays(key)) store.removeItem(key);
    } catch {
      // Storage can be blocked; the rest can still go.
    }
  }
  for (const pair of page.document.cookie.split(";")) {
    const name = pair.split("=")[0]?.trim() ?? "";
    if (name.startsWith("whether-")) page.document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
  }
};

const readStored = (): Record<string, string> => {
  const data: Record<string, string> = {};
  for (const key of TRANSFER_KEYS) {
    try {
      const value = window.localStorage.getItem(key);
      if (value !== null) data[key] = value;
    } catch {
      // Private mode can refuse storage reads; export what is readable.
    }
  }
  return data;
};

const CLEAR_WARNING =
  "This clears your figures, stage, runway range, the decision you picked, watched decisions, draft lines, recent questions and theme from this browser. It can't be undone.";

/**
 * Self-serve export, import and clear for the data this browser holds. No account:
 * a reader can move their profile and saved decisions to another device as a JSON
 * file, or remove everything held here without asking the owner.
 */
export function LocalDataControls() {
  const fileId = `local-data-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [status, setStatus] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);

  const exportData = () => {
    const payload = { version: 1, exportedAt: new Date().toISOString(), data: readStored() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `whether-browser-data-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus("Exported this browser’s data.");
  };

  const importData = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (typeof parsed !== "object" || parsed === null || !("data" in parsed)) throw new Error("missing data");
      const data: unknown = Reflect.get(parsed, "data");
      if (typeof data !== "object" || data === null || Array.isArray(data)) throw new Error("bad data");
      let count = 0;
      for (const [key, value] of Object.entries(data)) {
        if (!TRANSFER_KEYS.includes(key) || typeof value !== "string") continue;
        window.localStorage.setItem(key, value);
        count += 1;
      }
      setStatus(`Imported ${count} item${count === 1 ? "" : "s"}. Reloading…`);
      window.setTimeout(() => window.location.reload(), 400);
    } catch {
      setStatus("That file was not a Whether browser-data export.");
    } finally {
      event.target.value = "";
    }
  };

  const clearData = () => {
    if (!confirmingClear) {
      setConfirmingClear(true);
      return;
    }
    clearSavedData(window);
    setConfirmingClear(false);
    setStatus("Cleared. Reloading…");
    window.setTimeout(() => window.location.reload(), 400);
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-200">Manage this browser&rsquo;s data</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={exportData}
          className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center px-3 py-2 text-fluid-sm font-semibold"
        >
          Export data
        </button>
        <label
          htmlFor={fileId}
          className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] cursor-pointer items-center px-3 py-2 text-fluid-sm font-semibold"
        >
          Import and replace
        </label>
        <input id={fileId} type="file" accept="application/json,.json" className="sr-only" onChange={(event) => void importData(event)} />
        <button
          type="button"
          onClick={clearData}
          className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center px-3 py-2 text-fluid-sm font-semibold"
        >
          {confirmingClear ? "Yes, clear it" : "Clear saved data"}
        </button>
        {confirmingClear ? (
          <button
            type="button"
            onClick={() => setConfirmingClear(false)}
            className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center px-3 py-2 text-fluid-sm font-semibold"
          >
            Keep it
          </button>
        ) : null}
      </div>
      <output aria-live="polite" className="block min-h-[1.25rem] text-fluid-sm text-slate-300">
        {confirmingClear ? CLEAR_WARNING : (status ?? "")}
      </output>
    </div>
  );
}
