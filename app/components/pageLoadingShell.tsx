import { Skeleton } from "./skeleton";

type PageLoadingShellProps = {
  pageTitle: string;
  /**
   * "content": the narrow reading column of ContentPageShell (companies, roles).
   * "hub": the PageShell hub column (resources, search).
   * "report": the wide ReportShell frame (history, share).
   */
  variant?: "content" | "hub" | "report";
};

/**
 * Route-shaped Suspense fallback for reading routes that are not the weekly brief.
 *
 * RouteLoadingShell draws the report intro and first card, which is the wrong shape
 * for a content page or a report hub with a rail. These shells keep the same no-text
 * contract (aria-busy, no loading sentence) while matching the frame the page lands
 * in, so a soft navigation lands where the placeholder was.
 */
export function PageLoadingShell({ pageTitle, variant = "content" }: PageLoadingShellProps) {
  const listCards = (
    <div className="weather-grid gap-3 [--grid-max:2]">
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <Skeleton key={index} className="h-20 w-full rounded-lg bg-slate-500/18" />
      ))}
    </div>
  );

  const contentSection = (
    <section
      aria-label={pageTitle}
      aria-live="polite"
      aria-busy="true"
      className="space-y-4"
    >
      <Skeleton className="h-8 w-full max-w-md rounded-sm bg-slate-500/24" />
      <div className="weather-panel space-y-3 px-6 py-6 max-sm:px-0">
        <Skeleton className="h-7 w-72 max-w-full rounded-md bg-slate-500/36" />
        <Skeleton className="h-4 w-full max-w-2xl rounded-sm bg-slate-500/22" />
        <Skeleton className="h-4 w-3/4 rounded-sm bg-slate-500/20" />
        {listCards}
      </div>
    </section>
  );

  const reportSection = (
    <section
      aria-label={pageTitle}
      aria-live="polite"
      aria-busy="true"
      className="space-y-4"
    >
      <div className="weather-surface-secondary @container px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="space-y-3 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_auto] @3xl:items-start @3xl:gap-x-10 @3xl:space-y-0">
          <div className="min-w-0 space-y-2">
            <Skeleton className="h-3 w-20 rounded-sm bg-slate-500/28" />
            <Skeleton className="h-8 w-full max-w-xl rounded-md bg-slate-500/40" />
            <Skeleton className="h-4 w-full max-w-2xl rounded-sm bg-slate-500/24" />
          </div>
          <div className="space-y-3 @3xl:min-w-[14rem] @3xl:max-w-sm @3xl:shrink-0">
            <Skeleton className="h-3 w-40 rounded-sm bg-slate-500/22 @3xl:ml-auto" />
            <Skeleton className="h-11 w-36 rounded-lg bg-slate-500/28 @3xl:ml-auto" />
          </div>
        </div>
      </div>
      <div className="space-y-4 border-t border-[color:var(--border-default)] pt-6">
        <Skeleton className="h-6 w-72 max-w-full rounded-md bg-slate-500/36" />
        <Skeleton className="h-40 w-full rounded-xl bg-slate-500/18" />
        {listCards}
      </div>
    </section>
  );

  if (variant === "report") {
    return (
      <div className="weather-shell weather-page-enter relative isolate min-h-[100dvh] flex-1 overflow-x-clip text-slate-100">
        <div className="relative z-10 mx-auto w-full max-w-[96rem] px-[var(--weather-shell-pad-inline)] pb-8 pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:pt-4">
          {reportSection}
        </div>
      </div>
    );
  }

  if (variant === "hub") {
    return (
      <div className="weather-shell weather-page-enter relative isolate flex-1 overflow-x-clip text-slate-100">
        <div className="relative z-10 mx-auto w-full max-w-[96rem] px-[var(--weather-shell-pad-inline)] pb-8 pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:pt-4">
          <div className="mx-auto w-full max-w-4xl">{contentSection}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="weather-page-enter mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      {contentSection}
    </div>
  );
}
