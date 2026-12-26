"use client";

import { useId, useState, type ChangeEvent } from "react";
import { STORAGE_KEYS } from "../../lib/storage/keys";

const TRANSFER_KEYS: readonly string[] = Object.values(STORAGE_KEYS).filter((key) => key !== STORAGE_KEYS.landing);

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
    for (const key of TRANSFER_KEYS) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Continue clearing the rest.
      }
    }
    setStatus("Cleared this browser’s data. Reloading…");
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
          Import data
        </label>
        <input id={fileId} type="file" accept="application/json,.json" className="sr-only" onChange={(event) => void importData(event)} />
        <button
          type="button"
          onClick={clearData}
          className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center px-3 py-2 text-fluid-sm font-semibold"
        >
          {confirmingClear ? "Confirm delete" : "Clear browser data"}
        </button>
      </div>
      <output aria-live="polite" className="block min-h-[1.25rem] text-fluid-nano text-slate-400">
        {status ?? ""}
      </output>
    </div>
  );
}
