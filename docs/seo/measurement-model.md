# Content measurement model

Analytics model lives in `lib/contentMeasurement.ts`.

## Event schema
- `pagePath`
- `cluster`: `authority | pain | tool | vc`
- `intent`: `cfo | board | vp-product | vc-partner`
- `type`: `organic_entrance | cta_conversion | assisted_conversion`
- optional: `ctaId`
- optional: `internalPath` (for assisted conversion path reporting)

## Acquisition buckets
`source` is one of `search | social | ai | referral | direct | internal` (or absent on rows written
before classification existed). `ai` covers assistant referrals (ChatGPT, Perplexity, Claude,
Copilot, Gemini); a search engine is still `search` even when an assistant hosts it.

## Bounce rate (the `landing` stream)

Added 2026-12-08 (`lib/landingTelemetry.ts`, mounted site-wide by `app/components/landingBeacon.tsx`).
Before it, nothing measured whether a reader who arrived on a page opened a second one: the
activation funnel covers `/` only, and the route tracker covers moves between four routes.

- `landed`: the first page of a tab that arrived from outside the site, as its template
  (`/`, `/answers/*`, `/companies/*`, …, or `other`) and the arrival bucket above (never
  `internal`). A link from this site opened in a new tab is not a landing.
- `continued`: the first time that tab reaches a different page, with the landing's template.
  Client-side moves and full loads count alike. A reload of the landing page does not.
- Bounce for a template = 1 − continued ÷ landed. `bun run telemetry:landings` prints it per
  template for the last 30 days (`WHETHER_TELEMETRY_WINDOW_DAYS` to change), with the buckets.

No path, referrer, query, time on page or identifier is sent, and the intake refuses any other
key. Readers who turned measurement off on `/privacy` send nothing, so counts are a floor. A tab
whose second page is opened after the window closes counts as a bounce in that window. Read a
change against a dated baseline: the first weeks after release are the baseline, since no earlier
figure exists.

## Reporting outputs
- Organic entrances by cluster.
- AI-referred entrances per page (`aiEntrances30d`), beside search-referred entrances.
- CTA conversions by page.
- CTA conversions by cluster.
- Assisted conversions by internal link path.
- Event volume by intent tag.

## Use in dashboards
- Break down performance by cluster first, then by intent within cluster.
- Prioritize refreshes where entrance volume is high but CTA conversion is low.
- Use assisted path output to identify high-value internal links to preserve during rewrites.

## Decision-topic review

The priority map in `roadmap.md` is the editorial grouping for the eight decision topics. Keep the
existing telemetry `cluster` enum unchanged: its authority/pain/tool/vc values describe content
format, not these topics. Join by canonical `pagePath` when reviewing a topic.

For each priority cluster, record a dated 28-day baseline and compare like-for-like windows:

1. From Search Console: actual queries, landing pages, impressions, clicks and average position.
   Group query variants by the decision they ask about; do not invent volume estimates.
2. From the existing page-metrics artifact: `organicSearchEntrances30d`, `aiEntrances30d`, all
   entrances, acquisition buckets and copy CTA activations. Keep its 30-day window explicit rather
   than combining counts with the 28-day Search Console window as if they were one denominator.
3. From assisted-conversion events: paths into the weekly brief and planning. A click is not proof
   that a decision was adopted. A copy activation is not proof of successful pasting or sharing.
4. Review subscription and repeat-use evidence only if it can be attributed with the existing
   privacy-preserving telemetry. The current content events do not establish those outcomes;
   report unavailable attribution as unknown rather than estimating it.

Search Console access is an external prerequisite; no query baseline has been collected by this
change. Analytics credentials are required for `bun run seo:page-metrics`. Never treat a skipped
collection or an empty window as zero demand. Keep `/resolve` and the answer pages on their existing
trackers, and preserve source classification when interpreting organic acquisition.

Expand a cluster when real query evidence and useful downstream actions support it. When impressions
exist but clicks are weak, review query fit and snippets; when visits arrive without useful actions,
review the answer and artifact before adding more pages.

## Dated reads

Each read of the streams above is a note here rather than a table that goes stale:
`search-console-read-2026-12-08.md` (Search Console, indexed pages, crawler volume) and
`traffic-read-2026-12-13.md` (who requests the site, and what the counters do and do not record).
