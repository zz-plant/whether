import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ConfidenceRecordSection } from "../../../../app/components/history/confidenceRecord";

/*
 * How often conditions held at each distance from a change line, one bar a row. It was a dot a
 * band on a published-against-held square, beside a table of the same figures, until 2026-12-23.
 * The bar and the figures are one row now, so they cannot disagree.
 */
describe("how often conditions held, by distance", () => {
  const html = renderToStaticMarkup(<ConfidenceRecordSection />);
  const body = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
  const rows = body.split("<tr").slice(1).map((row) => {
    const words = row.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const [, held, heldMonths, months, published] = /(\d+)% (\d+) of (\d+) (\d+)%/.exec(words) ?? [];
    const [, barHeld, mark] = /data-held="(\d+)" data-published="(\d+)"/.exec(row) ?? [];
    const width = /width:([\d.]+)%/.exec(row)?.[1];
    return {
      held: Number(held), heldMonths: Number(heldMonths), months: Number(months), published: Number(published),
      barHeld: Number(barHeld), mark: Number(mark), width: Number(width),
    };
  });

  it("draws each bar from zero, at the percent its row prints", () => {
    assert.ok(rows.length >= 3, "the study renders its rows from the archive");
    for (const row of rows) {
      assert.equal(row.barHeld, row.held);
      assert.equal(row.mark, row.published);
      assert.equal(Math.round(row.width), row.held);
      assert.equal(Math.round((row.heldMonths / row.months) * 100), row.held, "the count is the percent's own");
    }
  });

  it("still bears out the paragraph's fixed claim that every band held more often than published", () => {
    /* The sentence is written, not derived. The archive grows each month; the day a bar stops
       short of its mark this fails, and the sentence has to change with it. */
    assert.match(html, /At every distance, conditions stayed the\s+same more often than the percent we published/);
    assert.deepEqual(rows.filter((row) => row.held <= row.published), []);
  });

  it("says how few months the thinnest band rests on", () => {
    const thinnest = Math.min(...rows.map((row) => row.months));
    const said = /There are only (\d+) months in the .+? group, and one month either way moves it (\d+) points/.exec(html);
    if (thinnest >= 30) assert.equal(said, null);
    else assert.deepEqual([Number(said?.[1]), Number(said?.[2])], [thinnest, Math.round(100 / thinnest)]);
  });
});
