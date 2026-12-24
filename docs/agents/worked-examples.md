# Worked examples

One merged pull request for each common kind of change, picked because it is small, complete and easy to follow. Read its diff before starting a change like it: `git log --oneline --grep='(#1996)'` finds the commit, then `git show <commit>`. File paths in older ones may have moved since; `git log --follow <path>` finds them.

| Change | Example | What to copy from it |
| --- | --- | --- |
| Fix something a reader reported | #1968, the runway planner losing a plan | One test named for what the reader does, the state kept where it belongs, and a line in the decision log. |
| Fix a style or a control | #1971, the copy button's label | Three files. The test renders the control and checks the state that was wrong. |
| Reword something | #1973, naming the quarters a study counted | The words change where they are defined, so every page follows. |
| Add a chart | #1996, long and short rates since 1990 | The numbers are built and tested in `lib/report/`. The component only draws. |
| Change an existing chart | #1995, spacing the years on History | Shared drawing pieces from `docs/design/shared-pieces.md`, checked on a phone too. |
| Add a page | #1935, four answer pages | Content in `content/`, the live reading from shared code, and an indexing decision for each page. |
| Retire a page | #1930, the company-role pages | Redirects, sitemap, navigation, docs and tests all go in one change. |
| Add something to share or export | #1994, the board memo | Public data built on the server, the reader's figures added in the browser. |
| Extend an agent tool | #1990, sending a plan as figures | The input, its refusal, the interface guide and the test change together. |
| Harden an API route | #1897, 400s for malformed input | One shared helper, used by every route that had the fault. |
| Add a scheduled check | #2006, the repeated-copy email | A pure function with tests, one step in the daily run, and one email only when there is news. |
| Fix a data source | #1951, FRED refusing a download | A fallback tested against the real failure, with the source still named. |
| Test an idea about the scoring | #1942, the candidate engine | Research files only. The live engine and its version don't change. |
| Repair a test that depends on order | #1988, two `/signals` tests | The test sets up what it needs. Nothing is skipped or retried. |

When a change goes well and none of these fits it, add it here in the same pull request.
