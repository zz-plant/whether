"use client";

import { useId, useState, type DragEvent } from "react";

/**
 * A text/CSV drop zone that also accepts pasted text, with a visible privacy line.
 * Files are read in the browser only; nothing is uploaded by this primitive.
 */
export function DropZone({
  id,
  label,
  value,
  onChange,
  rows = 4,
  accept = ".csv,text/csv,text/plain,.txt,.md",
  privacyNote,
  placeholder,
  className = "",
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  rows?: number;
  accept?: string;
  privacyNote?: string;
  placeholder?: string;
  className?: string;
}) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const fieldId = id ?? `drop-zone-${generatedId}`;
  const fileId = `${fieldId}-file`;
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const readFile = async (file: File) => {
    if (!/\.(csv|txt|md|tsv)$/i.test(file.name) && !file.type.startsWith("text/")) {
      setError("Drop a CSV or text file.");
      return;
    }
    try {
      onChange(await file.text());
      setError(null);
    } catch {
      setError("That file could not be read.");
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void readFile(file);
  };

  return (
    <div
      data-drop-zone
      className={`space-y-2 ${className}`.trim()}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <label htmlFor={fieldId} className="block text-xs font-mono uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <textarea
        id={fieldId}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`weather-control font-mono ${dragging ? "outline outline-2 outline-[var(--accent-action)]" : ""}`.trim()}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-fluid-nano text-slate-400">
        <span className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={fileId}
            className="weather-button weather-focus-ring inline-flex min-h-[44px] cursor-pointer items-center px-3 py-1.5 text-fluid-sm font-semibold"
          >
            Choose file
          </label>
          <input
            id={fileId}
            type="file"
            accept={accept}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
          <span>or drop a CSV or text file here, or paste it above.</span>
        </span>
        {privacyNote ? <span>{privacyNote}</span> : null}
      </div>
      {error ? <p className="text-fluid-nano text-line-crossed-fg">{error}</p> : null}
    </div>
  );
}
