import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BriefSourceNote } from "../../../../app/brief/[week]/briefSourceNote";
import { ENGINE_VERSION } from "../../../../lib/regimeEngine";
import {
  readBriefSourceFile,
  redoWeekFromFiles,
  saveBriefSourceFiles,
} from "../../../../lib/report/brief/briefSourceData";
import { PublishedBriefSchema, findPublishedBrief, getPublishedBriefs, type PublishedBrief } from "../../../../lib/report/brief/publishedBriefs";
import { GET } from "../../../../app/brief/[week]/source/[file]/route";
import { MemoryBucket } from "../../../fixtures/memoryBucket";

/*
 * A published week, redone from the file saved with it. The fixture is nine rows of Treasury's own
 * 2026 daily rates file, in its real columns, read on 2026-12-22: the record dates of every week
 * that stored its rates, and two others.
 */
const TREASURY_2026 = readFileSync("tests/fixtures/treasuryDailyRates2026.csv", "utf8");

const serving = (bodies: Record<string, string>) => {
  const asked: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    asked.push(url.href);
    const body = bodies[url.searchParams.get("field_tdr_date_value") ?? ""];
    return body === undefined ? new Response("", { status: 404 }) : new Response(body);
  };
  return { fetcher, asked };
};

const publishedWeek = (slug: string): PublishedBrief => {
  const brief = findPublishedBrief(slug);
  assert.ok(brief, slug);
  return brief;
};

const w51 = publishedWeek("2026-w51");
const now = new Date("2026-12-28T14:05:00.000Z");

describe("a week's source file", () => {
  it("saves the file, and the saved bytes alone give the week's rates and its published scores", async () => {
    const bucket = new MemoryBucket();
    const { fetcher, asked } = serving({ "2026": TREASURY_2026 });
    const files = await saveBriefSourceFiles({ record: w51, bucket, fetcher, now });

    assert.equal(asked.length, 1);
    assert.match(asked[0] ?? "", /^https:\/\/home\.treasury\.gov\//, "nothing from FRED is fetched to be kept");
    const [file] = files;
    assert.ok(file);
    assert.equal(file.name, "treasury-daily-rates-2026.csv");
    assert.equal(file.retrievedAt, now.toISOString());
    assert.deepEqual(bucket.puts, [`weeks/2026-w51/${file.sha256}.csv`]);

    const saved = await readBriefSourceFile(bucket, w51.slug, file);
    assert.ok(saved);
    const text = new TextDecoder().decode(saved);
    assert.equal(text, TREASURY_2026, "byte for byte what Treasury served");
    /* The rates are taken out of the record first, so only the file can supply them. */
    const redo = redoWeekFromFiles(w51, [text]);
    assert.ok(redo.ok, redo.ok ? "" : redo.reason);
    assert.deepEqual(redo.scores, { tightness: 90, riskAppetite: 46 });
    assert.deepEqual(redo.scores, { tightness: w51.scores?.tightness, riskAppetite: w51.scores?.riskAppetite });

    /* What the record keeps is a record the archive accepts. */
    assert.deepEqual(PublishedBriefSchema.parse({ ...w51, sourceFiles: files }).sourceFiles, files);
  });

  it("redoes every published week this engine scored", () => {
    const weeks = getPublishedBriefs().filter((brief) => brief.scores?.engineVersion === ENGINE_VERSION && brief.recordDate.startsWith("2026"));
    assert.ok(weeks.length >= 6);
    for (const brief of weeks.filter(({ recordDate }) => recordDate <= "2026-12-18")) {
      const redo = redoWeekFromFiles(brief, [TREASURY_2026]);
      assert.ok(redo.ok, `${brief.slug}: ${redo.ok ? "" : redo.reason}`);
    }
  });

  it("scores with the file's rates, not the record's", () => {
    /* The file and the record agree on a wrong rate: the scores then have to disagree. */
    const wrong = { ...w51, inputs: { ...w51.inputs, macro: w51.inputs?.macro ?? {}, yields: { oneMonth: 3.6, threeMonth: 4.42, twoYear: 4.81, tenYear: 4.98 } } };
    const redo = redoWeekFromFiles(wrong, [TREASURY_2026.replace("12/18/2026,4.31", "12/18/2026,3.60")]);
    assert.deepEqual(redo, { ok: false, reason: "the file scores 18/46 and the record says 90/46" });
  });

  it("keeps nothing that does not reproduce the week", async () => {
    const cases: Array<[string, Record<string, string>, RegExp]> = [
      ["another rate for the day", { "2026": TREASURY_2026.replace("12/18/2026,4.31", "12/18/2026,4.29") }, /oneMonth on 2026-12-18 is 4\.29 in the file and 4\.31 in the record/],
      ["no row for the day", { "2026": TREASURY_2026.replace(/^12\/18.*\n/m, "") }, /no row for 2026-12-18/],
      ["an empty 200", { "2026": "" }, /returned no data/],
      ["no answer", {}, /HTTP 404/],
    ];
    for (const [name, bodies, reason] of cases) {
      const bucket = new MemoryBucket();
      await assert.rejects(saveBriefSourceFiles({ record: w51, bucket, fetcher: serving(bodies).fetcher, now }), reason, name);
      assert.deepEqual(bucket.puts, [], name);
    }
    const early = publishedWeek("2026-w38");
    await assert.rejects(saveBriefSourceFiles({ record: early, bucket: new MemoryBucket(), fetcher: serving({ "2026": TREASURY_2026 }).fetcher }), /did not store the figures/);
  });

  it("saves the prior year's file too when the three-month window reaches into it, and checks both ends", async () => {
    assert.ok(w51.inputs);
    const january: PublishedBrief = {
      ...w51,
      slug: "2027-w02",
      recordDate: "2027-01-15",
      inputs: { ...w51.inputs, baseRateWindow: { compareDate: "2026-10-06", compareValue: 4.06, latestDate: "2027-01-15", latestValue: 4.31 } },
    };
    const header = TREASURY_2026.split("\n")[0] ?? "";
    const files2027 = `${header}\n${(TREASURY_2026.split("\n")[1] ?? "").replace("12/18/2026", "01/15/2027")}\n`;
    const bucket = new MemoryBucket();
    const files = await saveBriefSourceFiles({ record: january, bucket, fetcher: serving({ "2026": TREASURY_2026, "2027": files2027 }).fetcher, now });
    assert.deepEqual(files.map(({ year }) => year), [2026, 2027]);
    assert.equal(bucket.puts.length, 2);

    const wrongOctober = TREASURY_2026.replace("10/06/2026,4.06", "10/06/2026,4.00");
    await assert.rejects(
      saveBriefSourceFiles({ record: january, bucket: new MemoryBucket(), fetcher: serving({ "2026": wrongOctober, "2027": files2027 }).fetcher, now }),
      /oneMonth on 2026-10-06 is 4 in the file and 4\.06 in the record/,
    );
  });

  it("never writes over a file, and never serves one that has changed", async () => {
    const bucket = new MemoryBucket();
    const { fetcher } = serving({ "2026": TREASURY_2026 });
    const [file] = await saveBriefSourceFiles({ record: w51, bucket, fetcher, now });
    await saveBriefSourceFiles({ record: w51, bucket, fetcher, now });
    assert.equal(bucket.puts.length, 1, "a second attempt at the week finds its file there");

    assert.ok(file);
    const [key] = bucket.puts;
    assert.ok(key);
    bucket.objects.set(key, new TextEncoder().encode(TREASURY_2026.replace("4.31", "4.32")).buffer);
    assert.equal(await readBriefSourceFile(bucket, w51.slug, file), null);
  });
});

describe("where a published week's rates can be checked", () => {
  it("says that no copy was saved for the weeks already published, and never offers one", () => {
    for (const brief of getPublishedBriefs().filter(({ publishedAt }) => publishedAt < "2026-12-22")) {
      assert.equal(brief.sourceFiles, undefined, `${brief.slug} gained a file after it was published`);
    }
    const html = renderToStaticMarkup(<BriefSourceNote brief={w51} />);
    assert.match(html, /We didn’t save a copy of the source file when we published this week/);
    assert.match(html, /href="https:\/\/home\.treasury\.gov\//);
    assert.doesNotMatch(html, /\/source\//);
  });

  it("offers a saved copy with its hash, and links what belongs to someone else", () => {
    const sha256 = "a".repeat(64);
    const html = renderToStaticMarkup(
      <BriefSourceNote
        brief={{ ...w51, sourceFiles: [{ name: "treasury-daily-rates-2026.csv", year: 2026, url: "https://home.treasury.gov/", retrievedAt: now.toISOString(), sha256, bytes: 1 }] }}
      />,
    );
    assert.match(html, /href="\/brief\/2026-w51\/source\/treasury-daily-rates-2026\.csv"/);
    assert.ok(html.includes(sha256));
    assert.match(html, /belong to their publishers\. These links go to the originals/);
  });
});

describe("downloading a week's source file", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "WHETHER_SOURCE_DATA");
    delete w51.sourceFiles;
  });
  const download = (week: string, file: string) =>
    GET(new Request(`https://whether.work/brief/${week}/source/${file}`), { params: Promise.resolve({ week, file }) });
  const name = "treasury-daily-rates-2026.csv";

  it("answers 404 for a week that saved none, and for a name its record does not carry", async () => {
    assert.equal((await download("2026-w51", name)).status, 404);
    assert.equal((await download("1999-w01", name)).status, 404);
  });

  it("serves the saved bytes, and says it cannot when they are missing or changed", async () => {
    const bucket = new MemoryBucket();
    w51.sourceFiles = await saveBriefSourceFiles({ record: w51, bucket, fetcher: serving({ "2026": TREASURY_2026 }).fetcher, now });
    assert.equal((await download("2026-w51", name)).status, 503, "no bucket is bound");

    Reflect.set(globalThis, "WHETHER_SOURCE_DATA", bucket);
    const response = await download("2026-w51", name);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), TREASURY_2026);
    assert.equal(response.headers.get("content-disposition"), `attachment; filename="whether-2026-w51-${name}"`);
    assert.equal((await download("2026-w51", "other.csv")).status, 404);

    bucket.objects.clear();
    assert.equal((await download("2026-w51", name)).status, 503);
  });
});
