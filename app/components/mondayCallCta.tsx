import { SubscribeForm } from "./SubscribeForm";

/**
 * The Monday email, offered where a hub page has just told a reader what the week means.
 *
 * The role and company hubs are the acquisition surfaces outside the brief itself, and until
 * 2026-12-13 they sent a reader onward to more of the same pages without ever offering the
 * weekly ritual. One field, one button, the same inline form the brief uses.
 */
export function MondayCallCta({ lead }: { lead: string }) {
  return (
    <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
      <h2 className="text-lg font-semibold text-slate-100">The weekly brief by email</h2>
      <p className="text-sm text-slate-300">{lead}</p>
      <SubscribeForm inline moreHref="/share#subscribe-email" />
    </section>
  );
}
