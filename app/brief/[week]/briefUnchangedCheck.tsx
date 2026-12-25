"use client";

import { useState } from "react";
import { formatDateUTC } from "../../../lib/formatters";
import { BRIEF_HISTORY_URL, checkBriefUnchanged, describeTamperCheck, type TamperCheck } from "../../../lib/report/brief/briefTamperCheck";
import { ActionLink } from "../../components/ui/actionLink";

/**
 * Lets a reader confirm a published brief is the one that went out (2026-12-22): their browser
 * compares this page's record with the first dated copy in the public repository
 * (`lib/report/brief/briefTamperCheck.ts`). GitHub is asked only on the press.
 */
export function BriefUnchangedCheck({ slug, publishedAt }: { slug: string; publishedAt: string }) {
  const [state, setState] = useState<"idle" | "checking" | TamperCheck>("idle");
  const result = typeof state === "string" ? null : state;
  const said = result?.kind === "compared" ? describeTamperCheck(result, formatDateUTC(result.copyDate)) : null;
  const check = async () => {
    setState("checking");
    setState(await checkBriefUnchanged({ slug, publishedAt }));
  };
  return (
    <div className="space-y-3" data-brief-check>
      <p className="max-w-[64ch] text-sm text-slate-300">
        There&rsquo;s a dated copy of every brief in our public repository. Your browser can fetch the first copy of this one from GitHub and compare it with this page.
      </p>
      <button type="button" onClick={() => void check()} disabled={state === "checking"} className="weather-button min-h-11 px-4 text-sm font-semibold">
        {state === "checking" ? "Comparing…" : "Compare the two"}
      </button>
      <output className="block space-y-1" data-brief-check-result={result?.kind}>
        {said && result?.kind === "compared" ? (
          <>
            <span className="type-section block">{said.verdict}</span>
            <span className="block text-sm text-slate-300">
              {said.detail} <ActionLink href={result.copyUrl} variant="inline">See that copy</ActionLink>
            </span>
          </>
        ) : null}
        {result?.kind === "unavailable" ? (
          <span className="block text-sm text-slate-300">We couldn&rsquo;t get a copy from GitHub, and can&rsquo;t tell either way. Try again, or read the history yourself.</span>
        ) : null}
      </output>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <ActionLink href={BRIEF_HISTORY_URL} variant="inline">Every change to the record</ActionLink>
        <a href={`/brief/${slug}/record.json`} download={`whether-${slug}.json`} className="weather-hit font-semibold text-sky-300 underline-offset-2 hover:underline">This brief as a file</a>
      </p>
      <p className="max-w-[64ch] text-xs text-slate-400">The repository is ours, so keep the file if you need proof that doesn&rsquo;t depend on us.</p>
    </div>
  );
}
