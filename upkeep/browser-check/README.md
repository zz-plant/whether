# Checking the site in Safari, and keeping a backup off Cloudflare

Two optional jobs that run apart from the site. If either stops, the site carries on, and says so
once by email.

| | WebKit on Cloudflare | Safari on a Mac |
| --- | --- | --- |
| Opens the main pages in | WebKit, the engine under Safari, on Linux | Safari itself, and an iPhone simulator if Xcode has one |
| Runs | Mondays, 01:30 UTC | Once a week at 5 PM, or at the next login |
| Also | | Saves the newest backup outside Cloudflare |
| Can miss | Apple's fonts, video formats, privacy features, the iPhone's moving address bar | A phone's screen size when Xcode is not installed |

Each leaves a report in the private bucket `whether-backups`. The site reads both every night and
emails what is new (`lib/delivery/browserChecks.ts`). What counts as broken is in `pages.mjs`: a page
that does not load, has no heading, lost its styling, scrolls sideways, is missing pictures, has a
script error (WebKit only), or whose light/dark button still does nothing after 15 seconds of trying.
That button is on the home page and stands for the rest: it works only once the page's scripts have started.

Create the bucket first: `docs/cloudflare-deployment-runbook.md`, "Backups".

## WebKit on Cloudflare

It is a Worker of its own, `whether-browser-check`, with one container. The site's release never
builds it. A week's run takes a few minutes of a half-CPU, 4 GB container, which fits inside what the
Workers Paid plan includes each month; past that it is about a cent a month.

To deploy it without a computer, add a second Workers Builds project in Cloudflare:

1. Workers & Pages, **Create**, **Import a repository**, `zz-plant/whether`.
2. Name it `whether-browser-check`.
3. Leave the build command empty. Set the deploy command to `cd upkeep/browser-check && ../../node_modules/.bin/cf deploy`.
4. Turn off builds for other branches, and set the build watch path to `upkeep/browser-check/*`, so pushes to the site don't start it.

Or, with Docker running: `bun install`, then `cd upkeep/browser-check && ../../node_modules/.bin/cf deploy`.

It checks the site on the first night after that, then every Monday. To stop it, delete the Worker.
When Playwright's version changes, change both lines in `container/Dockerfile` together.

## Safari on a Mac

Needs macOS and Node 20 or later. Safari opens by itself for about a minute; leave its window alone.

1. In Cloudflare, open **R2**, **Manage API tokens**, and create an account token with **Object Read & Write**, applied to `whether-backups` only.
2. Run `bash upkeep/browser-check/mac/install.sh` and paste the two keys when it asks. It then runs once so you can see it work.

The token goes in the Mac's Keychain. It can read and write that one bucket and nothing else.

The backups go to `~/Library/Application Support/whether-upkeep/backups`, readable by your account
alone and left out of Time Machine. **They hold subscribers' email addresses.** Copies past 35 days
are deleted, except the newest. `docs/cloudflare-deployment-runbook.md`, "Backups", says how to restore one.

- Run it now: `node ~/Library/Application\ Support/whether-upkeep/app/mac/run.mjs --now`
- See past runs: `~/Library/Application Support/whether-upkeep/log.txt`
- Update it after a change here: run `install.sh` again.
- Remove it: `bash upkeep/browser-check/mac/install.sh --remove`, then delete the token in Cloudflare.
