import { WeatherMap, type WeatherMapProps } from "./WeatherMap";
import { HOME_SECTIONS } from "../../../lib/report/home/homeSectionModel";

/** The weather map under its question, across the page's whole measure. Nothing where the week has no rules to draw. */
export function WeatherMapSection(props: WeatherMapProps) {
  if (props.areas.length === 0) return null;
  const { id, heading, lead } = HOME_SECTIONS.map;
  const headingId = `${id}-heading`;
  return (
    <section id={id} data-page-section={id} tabIndex={-1} aria-labelledby={headingId} className="weather-section-stack space-y-6 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400">
      <div className="space-y-2">
        <h2 id={headingId} className="type-section">{heading}</h2>
        <p className="max-w-[52ch] text-fluid-lg leading-snug text-[var(--app-text-secondary)]" data-section-lead>{lead}</p>
      </div>
      <WeatherMap {...props} />
    </section>
  );
}
