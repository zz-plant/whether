"use client";

import { useEffect, useState } from "react";
import { STORAGE_KEYS } from "../../../lib/storage/keys";
import { ActionLink } from "../ui/actionLink";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { createBrowserSource, useBrowserSource } from "../browserSource";

const OPEN_ACTIVITY_EVENT = "whether-open-activity";

type SeenCall = { recordDateLabel: string; regimeLabel: string; call: string };

const readSeenCall = (): SeenCall | null => {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.lastSeenCall) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const recordDateLabel = Reflect.get(parsed, "recordDateLabel");
    const regimeLabel = Reflect.get(parsed, "regimeLabel");
    const call = Reflect.get(parsed, "call");
    if (typeof recordDateLabel !== "string" || typeof regimeLabel !== "string" || typeof call !== "string") return null;
    return { recordDateLabel, regimeLabel, call };
  } catch {
    return null;
  }
};

const lastSeenSource = createBrowserSource<SeenCall | null>({
  read: readSeenCall,
  serverValue: null,
  refreshOnSubscribe: true,
});

type CurrentPosture = { week: string; summary: string; regime: string };

const POSTURE_CACHE_MS = 5 * 60 * 1000;
let cachedPosture: { at: number; value: CurrentPosture } | null = null;

const readPosture = (value: unknown): CurrentPosture | null => {
  if (typeof value !== "object" || value === null) return null;
  const week = Reflect.get(value, "week");
  const summary = Reflect.get(value, "summary");
  const regime = Reflect.get(value, "regime");
  return typeof week === "string" && typeof summary === "string" && typeof regime === "string" ? { week, summary, regime } : null;
};

/** The in-app activity view: this week's reading beside what this browser last saw. */
export function GlobalActivity() {
  const [open, setOpen] = useState(false);
  const [posture, setPosture] = useState<CurrentPosture | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const lastSeen = useBrowserSource(lastSeenSource);

  useEffect(() => {
    const handle = () => {
      const fresh = cachedPosture && Date.now() - cachedPosture.at < POSTURE_CACHE_MS ? cachedPosture.value : null;
      setPosture(fresh);
      setStatus(fresh ? "ready" : "loading");
      setOpen(true);
    };
    document.addEventListener(OPEN_ACTIVITY_EVENT, handle);
    return () => document.removeEventListener(OPEN_ACTIVITY_EVENT, handle);
  }, []);

  useEffect(() => {
    if (!open || posture) return;
    let cancelled = false;
    fetch("/api/posture/current", { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error("bad response");
        const parsed = readPosture(await response.json());
        if (!parsed) throw new Error("bad payload");
        cachedPosture = { at: Date.now(), value: parsed };
        if (!cancelled) {
          setPosture(parsed);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });
    return () => {
      cancelled = true;
    };
  }, [open, posture]);

  if (!open) return null;

  return (
    <Dialog open onOpenChange={(nextOpen) => { if (!nextOpen) setOpen(false); }}>
      <DialogContent className="max-w-lg space-y-4 p-5">
        <DialogTitle className="type-section">What changed</DialogTitle>
        {status === "loading" ? <p className="text-sm text-slate-400">Checking this week&rsquo;s reading…</p> : null}
        {status === "failed" ? <p className="text-sm text-line-crossed-fg">The current reading could not be reached.</p> : null}
        {status === "ready" && posture ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase tracking-wider text-slate-400">This week · {posture.week}</p>
              <p className="text-base leading-snug text-slate-100">{posture.summary}</p>
            </div>
            {lastSeen ? (
              <div className="space-y-1 border-t border-[color:var(--border-subtle)] pt-3">
                <p className="text-xs font-mono uppercase tracking-wider text-slate-400">Last seen in this browser</p>
                <p className="text-sm text-slate-300">{lastSeen.regimeLabel} · {lastSeen.recordDateLabel}</p>
                <p className="text-sm text-slate-400">{lastSeen.call}</p>
              </div>
            ) : (
              <p className="text-sm text-slate-400">This browser has not stored a previous visit yet.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <ActionLink href="/" variant="pill">Open this week&rsquo;s brief</ActionLink>
              <ActionLink href="/history" variant="pill">History</ActionLink>
              <ActionLink href="/signals#revisit-call" variant="pill">What would change it</ActionLink>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export const openActivity = () => {
  document.dispatchEvent(new CustomEvent(OPEN_ACTIVITY_EVENT));
};
