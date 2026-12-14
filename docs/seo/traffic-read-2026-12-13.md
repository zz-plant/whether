# Traffic read, 2026-12-13

What is actually being requested, and by whom, on the day the company-role and role-stage pages
were retired. Read from production request logs, not from the product's own counters, because the
counters cannot answer the second half of the question.

## Where the numbers come from

- **Requests, user agents, networks**: Workers Observability (`cf o11y telemetry query`), filtered
  to `$metadata.service = whether`. Unsampled for invocations; about three days of retention.
- **Product counters**: Analytics Engine `whether_telemetry` (`activation`, `landing`,
  `content-measurement`, `agent-tool`, `operator-workflow`), retained since 2026-09-12.
- **Search**: the 2026-12-08 Search Console read, covering 2026-09-07 to 2026-12-06.

Neither source records a referrer on a page view. `/privacy` section 5 and `isLandingEvent`
(`lib/landingTelemetry.ts`) refuse a payload key beyond the template and the arrival bucket, so
"from whom" exists only in the request logs, and only for the days they are kept.

## What gets requested

Inbound requests to the Worker, 2026-12-11 to 2026-12-13, from `url.path` groups. The stream also
carries outbound fetch logs (FRED at `/graph/fredgraph.csv`, Yahoo quotes under
`/api/global/delayed_quotes/`), which are excluded here.

| path | requests |
| --- | --- |
| `/` | 2,471 |
| `/signals` | 1,376 |
| `/api/mcp` | 278 |
| `/operate` | 173 |
| `/operate/financial` | 86 |
| `/history` | 65 |
| `/resources` | 45 |
| `/about` | 43 |
| `/api/telemetry/landing` | 40 |
| `/trust` | 29 |
| `/robots.txt` | 23 |

The homepage and `/signals` are most of it: about 1,280 requests a day for a site whose own counters
show about 12 homepage visits a day. The crawler volume is the same order as the 63k AI-crawler
requests in thirty days recorded in the 2026-12-08 read.

## Who asks

Three days, by user agent: Cloudflare AI Search 3,726, Amazonbot 4,440, MJ12bot 4,048, SemrushBot
3,180, ClaudeBot 2,776, RiverBot 833, plus a Chrome-on-Windows fleet of about 13.8k events spread
across OVH, Huawei Cloud, China Mobile and a Singapore hosting block, each address making one to
three requests. Cloudflare's verified-bot categories split 8,622 AI crawler, 7,347 SEO, 3,955 AI
search, 280 search crawler, 60 monitoring, 15 AI assistant. Networks: Cloudflare, OVH, Semrush,
Amazon, Anthropic, Google, then consumer mobile ranges in CN, BR and IN.

The rest is scanners, not readers: `GET https://whether.work/new/wp-includes/js/json2.js` from a
DigitalOcean address is the shape of it, along with the `/robots.txt` and `/api/mcp` probing that
the same crawlers do everywhere.

Caveat: those agent and network counts include subrequest and span events as well as inbound
requests, so read them as a mix, not as a request total.

## What the product's counters add

- **Landing** (live since 2026-12-08): 505 landings, 8 continuations. 502 are `direct`, 2 `search`,
  1 `internal`. The 12-11 and 12-12 figures (146 and 221) arrive inside twenty-minute windows around
  02:12 to 02:34 UTC, with zero continuations, on `/companies/*`, `/history/*`, `/brief/*` and
  `/roles/*`. Cloudflare's AI Search crawler made 1,458 requests in that same window. A crawler that
  renders the page fires the beacon and never opens a second one, which is what a 100% bounce rate
  on a page-rendering crawler looks like.
- **Activation** (28 days to 2026-12-13): 381 visits, 115 first visits, 36 orientations, 14 returns,
  0 commits. Weekly visits: 132, 71, 92, 86.
- **Operator workflow**: 178 route transitions, all internal movement between `/`, `/operate` and
  `/signals`.
- **Agent tools**: 371 MCP calls since 2026-11-09, 316 answered, 48 refused, 6 ungraded, 1 failed,
  running 20 to 42 a day through December. Top tools: `get_state`, `get_brief`, `get_comps`,
  `get_answer`, `get_analog_playbook`.
- **Search**: 461 pages indexed, 211 impressions, no clicks in three months, average position 10.4,
  no query above three impressions.
- **Interaction**: one `search` event and four `dead-click` events in three months of retention.

## What this changes

Nothing in the code; this is a read. It settles two open questions.

1. **The cross-product retirement was right.** The pages deleted on 2026-12-13 were being fetched and
   even rendered, never read: the `/companies/*` and `/history/*` landings that looked like traffic
   were the crawler bursts above. Nothing is lost by sending those URLs to a hub.
2. **The per-path line on `/trust` is a fetch count, not a readership count.** It will rank
   `/companies/*` and `/signals` highly for as long as crawlers outnumber people. That is a reason
   to keep the "events, not people" wording beside it, not a reason to change the number.

The one audience that is identifiable and growing is agents over `/api/mcp`. If effort goes
anywhere after maintenance, it is more likely to pay off there than in another page.

## What cannot be answered, and the cost of answering it

"From whom" is not in the product data, by design. `whether.work` is a Cloudflare zone, but nothing
in this repo reads zone analytics, so the request logs are the only source of user agent, network
and bot verdict, and they expire in about three days. Two ways to make the answer permanent:

- record a referrer on the landing event — a `/privacy` change, and the first personal-adjacent
  field this telemetry would carry;
- keep reading the logs by hand, on the schedule that already exists for Search Console.

Both are product decisions. Neither was taken here.

## What to recheck

- Two to four weeks after the 2026-12-13 deploy: `/companies/*` and `/roles/*` landings should fall
  to near zero, and the crawler's attention should move to the hubs that remain. A landings figure
  that stays high would mean the 308 is not being followed as a redirect.
- Search Console soft 404s, for the same reason: the deleted URLs should stop being reported as
  soft 404s and start being reported as redirects.
- Whether MCP call volume keeps climbing while page traffic stays flat. That difference is the only
  growth signal this read found.
