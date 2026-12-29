# Search Console and Cloudflare read, 2026-12-08

The first read of Search Console since the 2026-11-26 technical audit, with Cloudflare's Web
Analytics and AI Crawl Control beside it.

## What the data shows

- **Indexed, but not shown.** 461 pages indexed; 211 impressions and no clicks in three months
  (Sep 7 to Dec 6), at an average position of 10.4. No query had more than 3 impressions. The most
  shown pages were /api-docs, /trust, /concepts and /share.
- **Soft 404s and "crawled, not indexed" on content pages.** Ten soft 404s, mostly company-role and
  role-stage pages, and 51 pages crawled but not indexed, among them /resources, company pages and
  published weeks.
- **Why: the first HTML held almost none of the page.** Every route sits under `app/loading.tsx`,
  so a streamed render puts the loading shell in `<main>` and the page in hidden divs at the foot
  of `<body>`. Measured on the production build: `<main>` held 3 words on a company-role page (of
  737), 8 on a role-stage page (540), 13 on /resources (1,419) and 58 on an answer page (1,117), for
  Googlebot as for a browser. Crawlers that run no script, and extractors that drop hidden
  elements, see an empty page; Google judged some of them empty.
- **Crawlers are busy.** 63k AI-crawler requests in 30 days, 15k of them to `/` (1.3 GB);
  Googlebot about 300 a day, Bingbot 5.

## Fixed

`patches/vinext@<version>.patch` renders a crawler's request (`htmlLimitedBots`) and any render
that may be written to the shared ISR cache as a whole document: React waits for every Suspense
boundary before the first byte, so the content arrives inside `<main>`. Background ISR
revalidation already rendered this way. After the change, on the production build: 601 words in
`<main>` on the company-role page, 402 on role-stage, 1,152 on /resources and 982 on the answer
page, for Googlebot, Bingbot, OAI-SearchBot, ClaudeBot and Applebot. A browser on an uncached
route still streams. Pinned by `tests/lib/seo/htmlLimitedBots.test.ts`.

## What to recheck

Search Console's soft 404 and "crawled, not indexed" counts, indexed pages, and impressions on
company, role and answer pages, two and four weeks after the deploy.

## Follow-up, 2026-12-13

The company-role and role-stage cross-product is gone, not merely unsubmitted. The 300-odd
`/companies/:company/:role` pages and the `/roles/:role/:stage` variants were deleted on
2026-12-13 and both shapes 308 to their hub (`next.config.js`), so an old link lands on the
`/companies` or `/roles` page it belonged to. `app/sitemap.ts` keeps the hubs and one page per
company and role. The hubs now carry the Monday email form, and `formatLandingPathsLine`
(`lib/telemetry/activationFunnelReport.ts`) reports visits, returns and subscribes per arrival
page from the stored weekly record, so the question "is this hub worth keeping" has a number
rather than a click count read by hand.

## Follow-up on the December 17 redirect report

The submitted-page report contained 12 retired company-role URLs and eight history URLs.
The live history sitemap exposed two more redirects. The 2010 and 2011 year pages and all
eight quarters now have weekly readings after the archive expanded back to 1990. They serve
their own records again. Retired company-role URLs still lead to their company hubs and
stay out of the sitemap. `tests/app/redirectResolution.test.ts` checks the generated sitemap
against the redirect rules.

## Follow-up, 2026-12-29: why "raise now or wait" doesn't find the raise answer

Read without Search Console. Two search tools: DuckDuckGo, which draws on Bing's index, and the web
search an AI assistant calls. Google was not checked.

- **The raise answer is in neither index.** `site:whether.work/answers` on DuckDuckGo lists five
  answers and not `/answers/should-startups-raise-capital-now`, which was published in March. The
  assistant's search, limited to whether.work, returns nine pages and not that one.
- **What Bing holds is old.** Its copies of those five answers still carry "(Live operator answer)" or
  "tightness", wording removed by 2026-10-08. The crawl fixes of 2026-11-25 and 2026-12-08 are newer
  than those copies, and Bing asked for five pages in the day read on 2026-12-08, against
  Googlebot's 326.
- **Bing mostly holds what every page links to.** Its first ten results for the site are the home
  page, seven other pages, mostly ones the footer or header links, and two JSON endpoints.
- **Almost nothing links in.** DuckDuckGo finds no page on another site that names whether.work. The
  assistant's search finds one, the MCP server's listing on Glama, which Glama built from the
  official MCP registry.
- **The words differ.** The first four results for "should I raise now or wait startup" all have
  "raise now" and "wait" in the title. Ours said "raise capital now". "Startup funding climate this
  week" returns climate-technology pages.

Changed: both titles, a search description of their own, three questions and three watchouts on the
raise answer, a footer link to it on every page, and `searchEngineNotice` on `/api/health`, which
says whether the daily notice to Bing has a key to send with. Addresses are unchanged.

A title can't rank a page an index doesn't hold, so the first thing to recheck, two and four weeks
after the deploy, is whether `site:whether.work/answers` lists the raise answer.
