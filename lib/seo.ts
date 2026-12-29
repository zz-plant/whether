import type { Metadata } from "next";
import { siteUrl } from "./siteUrl";
import { decisionTransmissionSearchDescription } from "./report/wording/decisionTransmissionCopy";
import { formatMonthLongYearUtc, formatMonthYearShortFromValue } from "./formatters";

export const organizationName = "Whether";
/**
 * The category line, and the single source for it.
 *
 * Two nouns are load-bearing and neither may be substituted on an outward
 * surface: the product is the **Whether Weekly Brief**, and what it delivers is
 * the **weekly operating guidance**. Marketing surfaces kept minting third options
 * ("operating posture", "pacing authority", "decision-translation layer"), which
 * is fine internally and costly outwardly — this product spreads by someone
 * repeating it in a Slack channel, and a phrase that changes per surface does not
 * survive the retelling. See docs/editorial-guardrails.md -> Category line.
 */
export const websiteName = "Whether — Weekly Operating Guidance for Startup Leaders";
/*
 * The category line as a sentence: "Weekly operating guidance for startup leaders." The
 * record band's summary prints it on History (recordBand.tsx). Until 2026-12-22 a strip under
 * the header printed it on every other route. Derived from the title, so the two cannot drift.
 */
const [, categoryTitle = ""] = websiteName.split(" — ");
export const categorySentence = `${categoryTitle.charAt(0)}${categoryTitle.slice(1).toLowerCase()}.`;
/*
 * What a search result calls the site: the `WebSite` node's `name` and `og:site_name`. Both carried
 * `websiteName` until 2026-11-12, and Google's site-name system asks for the short name people use
 * for a site, not a tagline, so it was left to pick one. `websiteName` stays the default <title>.
 * "Whether" is also an ordinary word, so the alternates give Google the product's name and the
 * domain to fall back on.
 */
export const shortSiteName = organizationName;
export const siteAlternateNames: readonly string[] = ["Whether Weekly Brief", new URL(siteUrl).host];
/*
 * The line leads with the decisions, not the day. The record moves a few times a
 * year (`lineCrossingMonths` in `lib/report/history/trackRecord.ts`), so "each Monday"
 * as the opening promised news the weekly reading rarely has; the use that fits
 * is a pause-or-resume answer checked weekly and an email the day it changes.
 * "The day a line is crossed" (until 2026-11-03) named the mechanism on every
 * page; the reader's question is the answer, not the line. "Restart", not "resume"
 * (2026-11-10): the restart line's verb, as every row and email says it since 2026-10-30.
 * "Compare … with set limits", not "tell you when to" (2026-12-29): it says what the site does
 * and leaves the decision with the reader.
 */
export const canonicalPositioningLine =
  "We compare interest rates and credit markets with set limits for pausing or restarting hiring, spending and fundraising. Updated every Monday, with an email the day the guidance changes.";
/*
 * The category line as the homepage's first-visit orientation: whom it is for,
 * then the line itself. The page opens on the week's guidance, which says what
 * to do and never what the site is; a first-time reader met "Cloudy" and a
 * headline with no subject.
 */
export const homeOrientationLine =
  `For startup leaders: ${canonicalPositioningLine.charAt(0).toLowerCase()}${canonicalPositioningLine.slice(1)}`;
export const defaultSiteDescription =
  `${canonicalPositioningLine} ${decisionTransmissionSearchDescription}`;

/**
 * Where else the organization is on record. Search engines use `sameAs` to
 * tie the `Organization` node to profiles they already know; without it the
 * brand entity was anchored to nothing but its own homepage. Only the
 * organization's own presences belong here (the author's site is on the
 * Person node, in lib/publisher.ts).
 *
 * One entry is thin for a brand whose name is an ordinary English word, which
 * is the hardest case for entity resolution: "whether" appears in every corpus
 * a retrieval system holds, so the node needs corroborating identifiers rather
 * than more prose. A LinkedIn company page, an X profile, a Crunchbase entry
 * and a Wikidata item are the four that carry weight, and each belongs here the
 * day it exists. None are listed because none have been confirmed to exist —
 * an invented profile URL is a false claim about the organization, and a
 * `sameAs` pointing at a 404 is worse for entity resolution than a short list.
 */
export const organizationSameAs = ["https://github.com/zz-plant/whether"] as const;

/**
 * What the organization is about, as the site itself defines it.
 *
 * Derived from the two vocabularies that already exist — the signals the engine
 * publishes and the decision areas its rules are scoped to — so a topic cannot
 * be claimed here that no page covers. This is the other half of anchoring an
 * ambiguous brand name: `sameAs` says *which* entity, `knowsAbout` says what it
 * is competent in, and a retrieval system deciding whether to cite this site on
 * a hiring-under-tight-credit question reads the second one.
 */
export const organizationKnowsAbout = [
  "Macroeconomic conditions for startup operating decisions",
  "US Treasury yield curve",
  "Startup hiring decisions",
  "Startup fundraising timing",
  "Startup spending decisions",
  "Product roadmap pace",
  "New bets under tight funding",
] as const;

/** The site-level entity ids every page's graph points at. */
export const organizationId = `${siteUrl}#organization`;
export const websiteId = `${siteUrl}#website`;
const defaultSocialImagePath = "/api/og?template=report";

export const buildCanonicalUrl = (path: string) => new URL(path, siteUrl).toString();

const parseTitleDate = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/*
 * A month or an "updated" marker in a title is a claim about the data on the
 * page, so both take the data's own date: the reading an answer states, the
 * basket's read time on /comps, a guide's `updatedAt`. Never the clock and
 * never a literal; with no date, the title goes out without one rather than
 * with a guess. A searcher compares results by these markers, and the month
 * is the part of a title that goes stale first.
 */

/** "October 2026" from a dated value, or null when there is no date to name. */
export const formatTitleMonth = (value: string | null | undefined): string | null => {
  const date = parseTitleDate(value);
  return date ? formatMonthLongYearUtc(date.getUTCFullYear(), date.getUTCMonth() + 1) : null;
};

/**
 * "How much runway should a startup have? (updated Oct 2026)".
 *
 * The answer pages ended in "(Live operator answer)", which nobody searches
 * for and which said nothing a result list could compare. This says when the
 * page's content last changed.
 */
export const withUpdatedMarker = (title: string, value: string | null | undefined): string => {
  const date = parseTitleDate(value);
  return date ? `${title} (updated ${formatMonthYearShortFromValue(date.toISOString())})` : title;
};
export const buildSocialImageUrl = (path = defaultSocialImagePath) =>
  buildCanonicalUrl(path);

/*
 * The sizes `/api/og` draws a card at, by its `ratio` parameter. With none it draws the 1200x630
 * card every page names as `og:image`. Google's article guidance asks for 16:9, 4:3 and 1:1 images
 * too, and picks the one that fits the slot (Top Stories, Discover); given only the wide card, it
 * crops a square out of the middle and cuts both ends off each line. Only the weekly brief's chart
 * card is laid out to stretch, so `/api/og` honours `ratio` on that template alone.
 */
export const ogImageRatios = ["16x9", "4x3", "1x1"] as const;
export type OgImageRatio = (typeof ogImageRatios)[number];
export const ogImageRatioSizes: Readonly<Record<OgImageRatio, { width: number; height: number }>> = {
  "16x9": { width: 1200, height: 675 },
  "4x3": { width: 1200, height: 900 },
  "1x1": { width: 1200, height: 1200 },
};

export const buildOgImageUrl = (params?: Record<string, string>) => {
  const imageUrl = new URL("/api/og", siteUrl);

  if (params) {
    Object.entries(params).forEach(([key, value]) => imageUrl.searchParams.set(key, value));
  }

  return imageUrl.toString();
};

export const buildBreadcrumbList = (items: Array<{ name: string; path: string }>) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: buildCanonicalUrl(item.path),
  })),
});

/**
 * Safely serializes JSON-LD for embedding in a script tag.
 * Escapes characters that can terminate the script context in HTML.
 */
export const serializeJsonLd = (value: unknown) =>
  JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");

/**
 * Text for an XML text node or attribute in `/feed.xml` and `/news-sitemap.xml`: a `&` in a
 * call or a headline broke the document. One copy, where each route had its own.
 */
export const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* The /api/og templates that draw a title and subtitle a page supplies (the rest
   draw live data or a published record). Kept in step with `StaticOgTemplate`. */
const TEXT_CARD_TEMPLATES: ReadonlySet<string> = new Set([
  "operations",
  "signals",
  "method",
  "solutions",
  "guides",
  "reading",
  "record",
  "plain",
]);

/** A page title minus its section suffix ("Funding pressure watch | Whether"). */
const cardTitle = (title: string) => title.split(" | ")[0] ?? title;

/** A subtitle that ends on a word, inside what the card draws. */
const cardSubtitle = (description: string, maxLength = 160) => {
  const normalized = description.trim().replace(/\s+/g, " ");
  if (normalized.length <= maxLength) return normalized;
  const cut = normalized.slice(0, maxLength - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), Math.floor(maxLength * 0.6))).trimEnd()}\u2026`;
};

/**
 * What the share card for a page draws.
 *
 * A page that passed nothing used to get the bare `/api/og`, which is the *live
 * weekly card* — so 113 pages, the privacy policy and all 82 archive periods
 * among them, previewed this week's reading when shared. A page that wants the
 * live card now asks for it (`template: "report"`); everything else gets a card
 * with its own title and description, and a text template that names only a
 * template gets the page's words rather than a site-wide default subtitle.
 */
const resolveCardParams = (
  title: string,
  description: string,
  imageParams: Record<string, string> | undefined,
): Record<string, string> => {
  if (imageParams === undefined) {
    return { template: "plain", title: cardTitle(title), subtitle: cardSubtitle(description) };
  }
  if (TEXT_CARD_TEMPLATES.has(imageParams.template ?? "")) {
    return { title: cardTitle(title), subtitle: cardSubtitle(description), ...imageParams };
  }
  return imageParams;
};

/** The share card a page's metadata names, for structured data that must name the same image. */
export const buildPageImageUrl = (title: string, description: string, imageParams?: Record<string, string>) =>
  buildOgImageUrl(resolveCardParams(title, description, imageParams));

export const buildPageMetadata = ({
  title,
  description,
  path,
  imageAlt,
  imagePath,
  imageParams,
}: {
  title: string;
  description: string;
  path: string;
  imageAlt: string;
  imagePath?: string;
  imageParams?: Record<string, string>;
}): Metadata => {
  const canonicalUrl = buildCanonicalUrl(path);
  const imageUrl = imagePath
    ? buildSocialImageUrl(imagePath)
    : buildPageImageUrl(title, description, imageParams);

  return {
    title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      title,
      description,
      siteName: shortSiteName,
      images: [{
        url: imageUrl,
        width: 1200,
        height: 630,
        alt: imageAlt,
      }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
};
