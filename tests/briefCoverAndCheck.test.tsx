import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { BriefCoverArt } from "../app/components/briefCoverArt";
import { GET as getRecord } from "../app/brief/[week]/record.json/route";
import records from "../data/published_briefs.json";
import { buildBriefCover, describeBriefCover } from "../lib/report/briefCover";
import { checkBriefUnchanged, compareBriefRecords, describeTamperCheck } from "../lib/report/briefTamperCheck";
import { getPublishedBriefs } from "../lib/report/publishedBriefs";

const briefs = getPublishedBriefs();
const coverOf = (slug: string) => {
  const brief = briefs.find((entry) => entry.slug === slug);
  assert.ok(brief);
  return buildBriefCover(brief, briefs.filter((other) => other.recordDate < brief.recordDate));
};

describe("a published brief's cover", () => {
  it("draws every week its own picture, and the same one every time", () => {
    const drawn = briefs.map((brief) => renderToStaticMarkup(<BriefCoverArt cover={coverOf(brief.slug)} />));
    assert.equal(new Set(drawn).size, briefs.length);
    assert.deepEqual(coverOf("2026-w51"), coverOf("2026-w51"));
    for (const markup of drawn) assert.doesNotMatch(markup, /NaN|undefined|Infinity|#[0-9a-f]{3,8}\b/i);
  });

  it("puts the sun at risk appetite and draws more lines as funding pressure rises", () => {
    const week = briefs.find((brief) => brief.slug === "2026-w51");
    assert.ok(week?.scores);
    const at = (tightness: number, riskAppetite: number) => buildBriefCover({ ...week, scores: { ...week.scores!, tightness, riskAppetite } }, []);
    assert.ok(at(90, 80).sun.y < at(90, 20).sun.y);
    assert.ok(at(90, 50).contours.length > at(20, 50).contours.length);
  });

  it("leaves out what a week did not store, and says so", () => {
    const first = coverOf("2026-w31");
    assert.deepEqual([first.hills.length, first.contours.length], [0, 0]);
    assert.match(describeBriefCover(first), /stored no scores or rates/);
    assert.equal(coverOf("2026-w41").hills.length, 1, "no earlier brief stored its rates");
    assert.equal(coverOf("2026-w51").hills.length, 5);
  });
});

describe("checking that a published brief has not changed", () => {
  const stored = records.find((entry) => entry.slug === "2026-w51");
  const github = (copy: unknown[]) =>
    (async (input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (url.startsWith("https://api.github.com/")) {
        return Response.json([
          { sha: "bbb", commit: { committer: { date: "2026-12-21T00:40:00Z" } } },
          { sha: "aaa", commit: { committer: { date: "2026-12-20T02:00:00Z" } } },
        ]);
      }
      if (url.includes("/aaa/")) return Response.json([]);
      if (url.includes("/bbb/")) return Response.json(copy);
      return getRecord(new Request("https://whether.work/"), { params: Promise.resolve({ week: "2026-w51" }) });
    }) as typeof fetch;

  it("serves the stored entry key for key", async () => {
    const response = await getRecord(new Request("https://whether.work/"), { params: Promise.resolve({ week: "2026-W51" }) });
    assert.deepEqual(await response.json(), stored);
    assert.equal((await getRecord(new Request("https://whether.work/"), { params: Promise.resolve({ week: "2020-w01" }) })).status, 404);
  });

  it("compares with the first copy that held the week, whatever its key order", async () => {
    assert.ok(stored);
    const shuffled = Object.fromEntries(Object.entries(stored).reverse());
    const check = await checkBriefUnchanged({ slug: "2026-w51", publishedAt: stored.publishedAt }, github([shuffled]));
    assert.ok(check.kind === "compared");
    assert.deepEqual([check.changed, check.corrected, check.copyDate], [[], false, "2026-12-21T00:40:00Z"]);
    assert.equal(describeTamperCheck(check, "Dec 21, 2026").verdict, "Unchanged.");
  });

  it("names a part that was edited, and tells an added correction from an edit", async () => {
    assert.ok(stored);
    const edited = await checkBriefUnchanged({ slug: "2026-w51", publishedAt: stored.publishedAt }, github([{ ...stored, summary: "Something else." }]));
    assert.ok(edited.kind === "compared");
    assert.deepEqual(edited.changed, ["the guidance"]);
    const corrected = compareBriefRecords(stored, { ...stored, correction: "Corrected Dec 23: a typo." });
    assert.deepEqual([corrected.changed, corrected.corrected], [[], true]);
  });

  it("claims nothing when GitHub does not answer or holds no copy", async () => {
    assert.ok(stored);
    const down = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    assert.equal((await checkBriefUnchanged({ slug: "2026-w51", publishedAt: stored.publishedAt }, down)).kind, "unavailable");
    assert.equal((await checkBriefUnchanged({ slug: "2026-w51", publishedAt: stored.publishedAt }, github([]))).kind, "unavailable");
  });

  it("asks GitHub only on a press", () => {
    assert.doesNotMatch(readFileSync("app/brief/[week]/briefUnchangedCheck.tsx", "utf8"), /useEffect/);
  });
});
