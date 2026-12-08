import { classifyAcquisitionSource, isContentAcquisitionSource, type ContentAcquisitionSource } from "./contentMeasurement";
import { sendTelemetry } from "./telemetry/sendTelemetry";

/**
 * Landed, and then went somewhere else on the site (2026-12-08).
 *
 * The bounce rate this site never had. The activation funnel counts only `/`, and only
 * whether a control on it was used; the route tracker counts moves between four routes.
 * Neither says how many readers who arrive on a page from outside open a second page,
 * which is the number a visual change to a landing page is meant to move. On 2026-11-26
 * the only traffic figure anyone could read was the homepage's visit count
 * (docs/seo/technical-audit-2026-11-26.md).
 *
 * Two events per tab at most. `landed` on the first page of a visit that came from
 * outside the site, with the page's template and the arrival bucket; `continued` the
 * first time that tab reaches a different page. Bounce for a template is
 * 1 − continued ÷ landed (docs/seo/measurement-model.md has the query).
 *
 * What it carries is a page template, never a path: `/answers/*`, not the answer read,
 * so a row cannot name the company or role a reader looked up. No referrer, no query, no
 * time on page, no identifier. `isLandingEvent` refuses any other key.
 */

/* The site's first path segments, as their own templates. Anything else is "other", so a
   path somebody typed cannot become a new value in the stream. */
const LANDING_SECTIONS = [
  "about",
  "answers",
  "api-docs",
  "brief",
  "companies",
  "contact",
  "embed",
  "guides",
  "history",
  "operate",
  "privacy",
  "research",
  "resources",
  "roles",
  "search",
  "share",
  "signals",
  "terms-of-service",
  "toolkits",
  "trust",
] as const;

const LANDING_PAGE_GROUPS = [
  "/",
  "other",
  ...LANDING_SECTIONS.map((section) => `/${section}`),
  ...LANDING_SECTIONS.map((section) => `/${section}/*`),
] as const;

const isLandingSection = (value: string): value is (typeof LANDING_SECTIONS)[number] =>
  LANDING_SECTIONS.some((section) => section === value);

const isLandingPageGroup = (value: unknown): value is string =>
  typeof value === "string" && LANDING_PAGE_GROUPS.some((group) => group === value);

/** The template a path belongs to: "/", "/answers", "/answers/*", or "other". */
export const landingPageGroup = (pathname: string): string => {
  const segments = pathname.split("/").filter(Boolean);
  const [first, ...rest] = segments;
  if (first === undefined) return "/";
  if (!isLandingSection(first)) return "other";
  return rest.length > 0 ? `/${first}/*` : `/${first}`;
};

/* Not "internal": a landing is an arrival from outside, which the tracker decides before sending. */
type LandingSource = Exclude<ContentAcquisitionSource, "internal">;

type LandingEvent =
  | { type: "landed"; page: string; source: LandingSource }
  | { type: "continued"; page: string };

const LANDED_KEYS = new Set(["type", "page", "source"]);
const CONTINUED_KEYS = new Set(["type", "page"]);

/* Strict, as the dead-click and search validators are: a key beyond these is refused, so
   the stream cannot start carrying more than `/privacy` says it does. */
export const isLandingEvent = (input: unknown): input is LandingEvent => {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const entries = Object.entries(input);
  const payload: Record<string, unknown> = Object.fromEntries(entries);
  const keys = payload.type === "landed" ? LANDED_KEYS : payload.type === "continued" ? CONTINUED_KEYS : null;
  if (!keys || entries.length !== keys.size || entries.some(([key]) => !keys.has(key))) return false;
  if (!isLandingPageGroup(payload.page)) return false;
  if (payload.type === "continued") return true;
  return typeof payload.source === "string" && isContentAcquisitionSource(payload.source) && payload.source !== "internal";
};

const LANDING_TELEMETRY_ENDPOINT = "/api/telemetry/landing";

/** What this tab remembers: where it landed, and whether it has gone on since. */
type LandingState = { path: string; page: string; continued: boolean };

const isLandingState = (value: unknown): value is LandingState => {
  if (!value || typeof value !== "object") return false;
  const state: Record<string, unknown> = Object.fromEntries(Object.entries(value));
  return typeof state.path === "string" && isLandingPageGroup(state.page) && typeof state.continued === "boolean";
};

/**
 * What to send for a page view in this tab, and what the tab should remember after it.
 * Pure, for the test; the tracker reads the storage and the document and passes them in.
 *
 * - No state, and the document was loaded from another site, typed or bookmarked: `landed`.
 * - No state, and the referrer is this site (a link opened in a new tab): nothing, and the
 *   tab remembers it as already past its landing, so its moves are not counted either.
 * - State, a different path, not yet continued: `continued`, once.
 * - Anything else (a reload, the same page, a third page): nothing.
 */
export const resolveLandingStep = ({
  stored,
  pathname,
  referrer,
  currentHost,
}: {
  stored: unknown;
  pathname: string;
  referrer: string;
  currentHost: string;
}): { event: LandingEvent | null; next: LandingState | null } => {
  const page = landingPageGroup(pathname);
  if (!isLandingState(stored)) {
    const source = classifyAcquisitionSource(referrer, currentHost);
    if (source === "internal") return { event: null, next: { path: pathname, page, continued: true } };
    return { event: { type: "landed", page, source }, next: { path: pathname, page, continued: false } };
  }
  if (stored.continued || stored.path === pathname) return { event: null, next: null };
  return { event: { type: "continued", page: stored.page }, next: { ...stored, continued: true } };
};

export const trackLanding = (event: LandingEvent) => {
  sendTelemetry(LANDING_TELEMETRY_ENDPOINT, event);
};

type LandingSummaryRow = { page: string; landed: number; continued: number; bounce: number | null };

/**
 * Bounce by landing template, from the stream's events (`bun run telemetry:landings`).
 * `bounce` is 1 − continued ÷ landed, null where nothing landed; capped at the landings,
 * since a continue can arrive in a window whose landing fell just before it.
 */
export const summarizeLandings = (events: readonly LandingEvent[]): LandingSummaryRow[] => {
  const counts = new Map<string, { landed: number; continued: number }>();
  for (const event of events) {
    const row = counts.get(event.page) ?? { landed: 0, continued: 0 };
    if (event.type === "landed") row.landed += 1;
    else row.continued += 1;
    counts.set(event.page, row);
  }
  return [...counts.entries()]
    .map(([page, row]) => ({
      page,
      landed: row.landed,
      continued: row.continued,
      bounce: row.landed > 0 ? 1 - Math.min(row.continued, row.landed) / row.landed : null,
    }))
    .sort((left, right) => right.landed - left.landed || left.page.localeCompare(right.page));
};
