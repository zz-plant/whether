import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import PeriodPage, { generateMetadata } from "../../../app/history/[period]/page";
import { getPostureArchivePeriods } from "../../../lib/summary/postureArchive";
import { historySubject } from "../../../lib/report/history/trackRecordCopy";

/*
 * A closed quarter or year is found by its subject and its date, so both open the title. It was
 * "Q4 2018 conditions — Mostly Sunny" until 2026-12-25, which named neither startups nor funding.
 */
const MAX_DESCRIPTION = 160;
const metadataFor = async (slug: string) => generateMetadata({ params: Promise.resolve({ period: slug }) });

describe("history period titles", () => {
  it("open on the subject and the date, and no two are the same", async () => {
    const titles: string[] = [];
    for (const period of getPostureArchivePeriods()) {
      const { title, description } = await metadataFor(period.slug);
      assert.ok(typeof title === "string" && title.startsWith(`${historySubject(period.year)}, ${period.title}: `), `${period.slug}: ${JSON.stringify(title)}`);
      assert.ok(typeof description === "string" && description.startsWith(`${historySubject(period.year)} were `), `${period.slug}: ${description}`);
      assert.ok(description.length <= MAX_DESCRIPTION && !description.endsWith("…"), `${period.slug}: ${description}`);
      titles.push(title);
    }
    assert.ok(titles.length > 0);
    assert.equal(new Set(titles).size, titles.length);
  });

  /* The scores were tested against fundraising from 2012. 1999 reads Freezing, and startups raised
     more that year than in any before it, so its page must not say startup funding was Freezing. */
  it("claim startup funding only for the years the scores were tested on", async () => {
    assert.equal((await metadataFor("2018-q4")).title, "Startup funding conditions, Q4 2018: Mostly Sunny");
    assert.equal((await metadataFor("1999")).title, "Interest rate and credit conditions, 1999: Freezing");
  });

  it("say the same on the page and in its structured data", async () => {
    const { title } = await metadataFor("2018-q4");
    const html = renderToStaticMarkup(await PeriodPage({ params: Promise.resolve({ period: "2018-q4" }) }));
    assert.match(html, /<h1[^>]*>Startup funding conditions in Q4 2018<\/h1>/);
    assert.ok(html.includes(`"headline":${JSON.stringify(title)}`));
  });
});
