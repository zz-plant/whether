"use client";

import { useEffect, useState } from "react";
import { isMissingScript, nextReload, scheduleReload } from "../lib/runtime/missingScript";
import { ActionLink } from "./components/ui/actionLink";

const MINIFIED_RE = /^Minified React error #(\d+)/;

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[whether] render error:", error);
  }, [error]);

  const missingScript = isMissingScript(error);
  const [reload] = useState(() => (missingScript ? nextReload() : null));
  useEffect(() => (reload ? scheduleReload(reload) : undefined), [reload]);

  if (reload) {
    return (
      <div aria-live="polite" className="weather-shell flex min-h-[40vh] items-center justify-center px-4 py-16">
        <div className="max-w-lg text-center">
          <h1 id="page-error-heading" className="type-section text-slate-100">
            Reloading this page
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">
            Part of it didn&apos;t arrive, which can happen for a minute after we update the site. It reloads by itself.
          </p>
        </div>
      </div>
    );
  }

  /* One written sentence, never `error.message`: that is the text of whatever
     threw ("Cannot read properties of undefined…"), written for a console, and
     it printed here as the page's explanation. The console line above and the
     reference below still carry it for whoever debugs this. */
  const minifiedMatch = error.message?.match(MINIFIED_RE);

  return (
    <div role="alert" className="weather-shell flex min-h-[40vh] items-center justify-center px-4 py-16">
      <div className="max-w-lg text-center">
        <p className="type-kicker text-rose-200">Error</p>
        <h1 id="page-error-heading" className="type-section mt-2 text-slate-100">
          This page did not load
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          {missingScript
            ? "Part of it didn't arrive. Check your connection, then try again."
            : "Something went wrong building this page. Try again. If it fails a second time, a data source may be late. The data status page shows which."}
        </p>
        {minifiedMatch || error.digest ? (
          <p className="mt-2 text-xs text-slate-500 font-mono">
            {minifiedMatch ? `Ref #${minifiedMatch[1]}` : null}
            {minifiedMatch && error.digest ? " · " : null}
            {error.digest ? error.digest : null}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
          <button
            type="button"
            /* A script that failed to load stays failed until the page itself is loaded again. */
            onClick={missingScript ? () => window.location.reload() : reset}
            className="weather-cta weather-cta-primary"
          >
            Try again
          </button>
          {missingScript ? null : <ActionLink href="/signals#source-board" variant="inline">Check data status</ActionLink>}
        </div>
      </div>
    </div>
  );
}
