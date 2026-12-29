import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import {
  buildPublishedBriefPath,
  buildPublishedBriefSlug,
  describeBriefOutcome,
  findAdjacentPublishedBriefs,
  findPublishedBrief,
  findUnpublishedWeeks,
  getPublishedBriefs,
  groupPublishedBriefRuns,
  publishedBriefRunLabel,
  isPublishedBriefSlug,
  latestPublishedBrief,
  parsePublishedBriefs,
  publishedBriefAgeInDays,
  publishedBriefStaticParams,
  liveWeekLabel,
  publishedBriefWeekLabel,
  PUBLISHED_BRIEF_STALE_AFTER_DAYS,
  selectCitablePermalinkBrief,
} from "../../../../lib/report/brief/publishedBriefs";
import { formatWeekMondayUTC } from "../../../../lib/formatters";
import { formatIsoWeekSlug, getIsoWeekInfo, parseIsoWeekSlug } from "../../../../lib/isoWeek";

describe("iso week slugs", () => {
  it("round-trips a slug through parse and format", () => {
    const week = parseIsoWeekSlug("2026-w31");
    assert.deepEqual(week, { year: 2026, week: 31 });
    assert.equal(formatIsoWeekSlug(week!), "2026-w31");
  });

  it("zero-pads single digit weeks so slugs sort lexically", () => {
    assert.equal(formatIsoWeekSlug({ year: 2026, week: 7 }), "2026-w07");
  });

  it("rejects malformed and out-of-range slugs", () => {
    for (const slug of ["2026-w0", "2026-w54", "2026-31", "w31", "abcd-w31"]) {
      assert.equal(parseIsoWeekSlug(slug), null, `expected ${slug} to be rejected`);
    }
  });

  it("assigns a Thursday-anchored ISO week", () => {
    // 2026-01-01 is a Thursday, so it belongs to ISO week 1 of 2026.
    assert.deepEqual(getIsoWeekInfo(new Date("2026-01-01T00:00:00Z")), { year: 2026, week: 1 });
  });
});

describe("published briefs", () => {
  const briefs = getPublishedBriefs();

  it("loads at least the current week", () => {
    assert.ok(briefs.length > 0, "no published briefs — run `bun run brief:freeze`");
    assert.equal(briefs.length, publishedBriefStaticParams.length);
  });

  it("returns an empty list rather than throwing on malformed input", () => {
    assert.deepEqual(parsePublishedBriefs([{ slug: "2026-w31" }]), []);
  });

  it("keeps slugs unique and well formed", () => {
    const slugs = new Set(briefs.map((brief) => brief.slug));
    assert.equal(slugs.size, briefs.length);

    for (const brief of briefs) {
      assert.ok(parseIsoWeekSlug(brief.slug), `${brief.slug} is not an ISO week slug`);
      assert.equal(brief.slug, buildPublishedBriefSlug(brief.year, brief.week));
    }
  });

  it("carries a parseable publication date for every record", () => {
    for (const brief of briefs) {
      assert.ok(!Number.isNaN(new Date(brief.publishedAt).valueOf()), `${brief.slug} has an unparseable date`);
    }
  });

  it("orders newest first and exposes the newest as the canonical week", () => {
    const sorted = [...briefs].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    assert.deepEqual(
      briefs.map((brief) => brief.slug),
      sorted.map((brief) => brief.slug),
    );
    const [first] = briefs;
    assert.ok(first);
    assert.ok(latestPublishedBrief);
    assert.equal(latestPublishedBrief.slug, first.slug);
  });

  it("resolves known slugs and rejects unknown ones", () => {
    const [first] = briefs;
    assert.ok(first);
    assert.ok(isPublishedBriefSlug(first.slug));
    assert.equal(findPublishedBrief(first.slug)?.slug, first.slug);
    assert.equal(isPublishedBriefSlug("1999-w01"), false);
    assert.equal(findPublishedBrief("1999-w01"), undefined);
  });

  it("builds brief paths under /brief", () => {
    assert.equal(buildPublishedBriefPath("2026-w31"), "/brief/2026-w31");
  });

  it("walks adjacent weeks in reading order, oldest first", () => {
    const chronological = [...briefs].reverse();

    chronological.forEach((brief, index) => {
      const { previous, next } = findAdjacentPublishedBriefs(brief.slug);
      assert.equal(previous?.slug, chronological[index - 1]?.slug);
      assert.equal(next?.slug, chronological[index + 1]?.slug);
    });

    const oldest = chronological[0];
    const newest = chronological[chronological.length - 1];
    assert.ok(oldest);
    assert.ok(newest);
    assert.equal(findAdjacentPublishedBriefs(oldest.slug).previous, undefined);
    assert.equal(findAdjacentPublishedBriefs(newest.slug).next, undefined);
  });

  it("returns no neighbours for an unknown week rather than the ends of the list", () => {
    assert.deepEqual(findAdjacentPublishedBriefs("1999-w01"), { previous: undefined, next: undefined });
  });
});

describe("the week a brief is named by", () => {
  /* Until 2026-12-29 both came from the reading's date; the slug names the week now. */
  it("is the same for every week published before the rule changed", () => {
    for (const brief of getPublishedBriefs().filter(({ slug }) => slug <= "2026-w52")) {
      assert.equal(publishedBriefWeekLabel(brief), formatWeekMondayUTC(brief.recordDate), brief.slug);
    }
  });

  it("is the week a page gives the live reading that brief was made from", () => {
    const published = [
      { slug: "2027-w01", recordDate: "2026-12-31" },
      { slug: "2026-w53", recordDate: "2026-12-29" },
    ];
    assert.equal(liveWeekLabel("2026-12-31", published), "Jan 4, 2027", "Monday's brief and the page that links to it");
    assert.equal(liveWeekLabel("2027-01-06", published), "Jan 4, 2027");
    assert.equal(liveWeekLabel("2026-12-31", published.slice(1)), "Dec 28, 2026", "before Monday's brief is out");
    assert.equal(liveWeekLabel("2027-01-12", published), "Jan 11, 2027", "a reading newer than the brief names its own week");
    assert.equal(liveWeekLabel("2026-12-22", published), "Dec 21, 2026", "a later brief does not rename an earlier reading");
  });
});

describe("citable permalink recency gate", () => {
  const latest = latestPublishedBrief;
  if (!latest) throw new Error("expected a latest published brief");

  const shiftDays = (isoDate: string, days: number) =>
    new Date(Date.parse(isoDate) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  it("measures the archive gap in days against the live record date", () => {
    assert.equal(publishedBriefAgeInDays(latest, latest.recordDate), 0);
    assert.equal(publishedBriefAgeInDays(latest, shiftDays(latest.recordDate, 7)), 7);
  });

  it("treats an unparseable record date as unvouchable rather than fresh", () => {
    assert.equal(publishedBriefAgeInDays(latest, "not-a-date"), null);
    assert.equal(selectCitablePermalinkBrief("not-a-date"), undefined);
  });

  it("offers the frozen week while the archive is keeping up", () => {
    assert.equal(selectCitablePermalinkBrief(latest.recordDate)?.slug, latest.slug);
    assert.equal(
      selectCitablePermalinkBrief(shiftDays(latest.recordDate, PUBLISHED_BRIEF_STALE_AFTER_DAYS))?.slug,
      latest.slug,
    );
  });

  /* A replayed or saved reading is not described by a week frozen after it. Until
     2026-10-07 the Aug 28 golden fixture cited w40 (Sep 29), and each freeze moved it. */
  it("never cites a week frozen after the reading", () => {
    const dayBefore = shiftDays(latest.recordDate, -1);
    const cited = selectCitablePermalinkBrief(dayBefore);
    assert.notEqual(cited?.slug, latest.slug);
    if (cited) {
      assert.ok(cited.recordDate <= dayBefore, `${cited.slug} is dated ${cited.recordDate}, after ${dayBefore}`);
    }
    assert.equal(selectCitablePermalinkBrief("2000-01-03"), undefined, "a reading before the archive cites nothing");
  });

  it("withholds the permalink once the freeze job has fallen behind", () => {
    // The failure this guards: the archive stops being written, and the homepage
    // keeps date-stamping itself with the last week that was frozen.
    assert.equal(
      selectCitablePermalinkBrief(shiftDays(latest.recordDate, PUBLISHED_BRIEF_STALE_AFTER_DAYS + 1)),
      undefined,
    );
    assert.equal(selectCitablePermalinkBrief(shiftDays(latest.recordDate, 60)), undefined);
  });
});

/*
 * /history lists the published weeks as runs (2026-10-27): consecutive weeks that
 * published the same conditions and the same summary are one entry, so four
 * Freezing weeks of two sentences are two cards, not four.
 */
describe("published brief runs", () => {
  const briefs = getPublishedBriefs();
  const runs = groupPublishedBriefRuns(briefs);

  it("keeps every week, in order, and joins only the same guidance", () => {
    assert.deepEqual(runs.flat().map((brief) => brief.slug), briefs.map((brief) => brief.slug));
    for (const run of runs) {
      const [first] = run;
      assert.ok(first);
      for (const brief of run) {
        assert.equal(brief.regime, first.regime);
        assert.equal(brief.summary, first.summary);
      }
    }
    for (const [index, run] of runs.entries()) {
      const next = runs[index + 1]?.[0];
      const last = run.at(-1);
      if (next && last) {
        assert.ok(
          next.regime !== last.regime || next.summary !== last.summary || findUnpublishedWeeks(next, last).length > 0,
          "a run ends where the guidance changes or a week has no brief",
        );
      }
    }
  });

  it("names one week, or the span of a run within one year", () => {
    const single = runs.find((run) => run.length === 1);
    if (single) assert.match(publishedBriefRunLabel(single), /^Week of [A-Z][a-z]{2} \d{1,2}, \d{4}$/);
    const span = runs.find((run) => run.length > 1);
    if (span) assert.match(publishedBriefRunLabel(span), /^Weeks of [A-Z][a-z]{2} \d{1,2}(, \d{4})? – [A-Z][a-z]{2} \d{1,2}, \d{4}$/);
  });
});

/*
 * A published week is the only place the product can be checked against itself,
 * and the page used to stop at the week's own delta. The outcome is derived from
 * two records and claims nothing the archive does not hold.
 */
describe("what happened after a published week", () => {
  it("reports a change in conditions, naming both readings", () => {
    const brief = findPublishedBrief("2026-w31");
    const next = findPublishedBrief("2026-w38");
    assert.ok(brief && next);
    const outcome = describeBriefOutcome(brief, next);
    assert.equal(outcome.kind, "superseded");
    if (outcome.kind !== "superseded") return;
    assert.equal(outcome.held, false);
    assert.notEqual(outcome.from, outcome.to);
    assert.equal(outcome.slug, "2026-w38");
    assert.match(outcome.weekLabel, /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
    assert.ok(outcome.changeLine.length > 0, "it carries the line the brief published");
  });

  it("reports a held week as held, with the same conditions twice", () => {
    const brief = findPublishedBrief("2026-w38");
    const next = findPublishedBrief("2026-w39");
    assert.ok(brief && next);
    const outcome = describeBriefOutcome(brief, next);
    assert.equal(outcome.kind, "superseded");
    if (outcome.kind !== "superseded") return;
    assert.equal(outcome.held, true);
    assert.equal(outcome.from, outcome.to);
  });

  it("says only that it is the latest when no later brief exists", () => {
    const latest = latestPublishedBrief;
    assert.ok(latest);
    const outcome = describeBriefOutcome(latest, undefined);
    assert.equal(outcome.kind, "latest");
    assert.ok(outcome.changeLine.length > 0);
  });

  it("agrees with the adjacent-week lookup the page uses", () => {
    const brief = findPublishedBrief("2026-w40");
    assert.ok(brief);
    const { next } = findAdjacentPublishedBriefs(brief.slug);
    assert.ok(next);
    const outcome = describeBriefOutcome(brief, next);
    assert.equal(outcome.kind, "superseded");
    if (outcome.kind !== "superseded") return;
    assert.equal(outcome.slug, next.slug);
    assert.equal(outcome.weekLabel, publishedBriefWeekLabel(next));
  });
});
