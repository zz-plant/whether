import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";
import { FORM_D_INDEX_URL, summarizeQuarter } from "../../../lib/marketData/secFormD";
import { lastFinishedQuarter, readStoredRaises, refreshStartupRaises, shiftQuarter } from "../../../lib/marketData/startupRaisesStore";
import { FakeKv } from "../../fixtures/fakeKv";
import { formDFiles, formDZip, type Filing } from "../../fixtures/formD";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const COUNTED: Filing[] = [
  { id: "a", raised: "1000000" },
  { id: "b", raised: "5000000", industry: "Biotechnology" },
  { id: "c", raised: "20000000", industry: "Computers" },
  { id: "d", raised: "150000000" },
];

describe("one quarter of Form D filings", () => {
  it("counts young technology and biotech corporations that raised $1 million or more", () => {
    const raises = summarizeQuarter("2026Q3", formDFiles(COUNTED));
    assert.deepEqual(raises, {
      quarter: "2026Q3",
      companies: 4,
      medianUsd: 12_500_000,
      bySize: { from1m: 1, from5m: 1, from20m: 1, from100m: 1 },
    });
  });

  it("leaves out what is not a startup's new raise", () => {
    const left: Filing[] = [
      { id: "small", raised: "999999" },
      { id: "unsold", raised: "0" },
      { id: "amended", type: "D/A" },
      { id: "amended-as-new", amendment: "true" },
      { id: "test", live: "TEST" },
      { id: "merger", merger: "true" },
      { id: "restaurant", industry: "Restaurants" },
      { id: "fund", industry: "Pooled Investment Fund" },
      { id: "vehicle", entity: "Limited Liability Company" },
      { id: "old", age: "overFiveYears" },
      { id: "unformed", age: "yetToBeFormed" },
      { id: "co-issuer", primary: "NO" },
    ];
    assert.equal(summarizeQuarter("2026Q3", formDFiles([...COUNTED, ...left])).companies, 4);
  });

  it("counts a company that files twice once, at its larger raise", () => {
    const raises = summarizeQuarter("2026Q3", formDFiles([
      { id: "first", cik: "77", raised: "3000000" },
      { id: "second", cik: "77", raised: "9000000" },
    ]));
    assert.equal(raises.companies, 1);
    assert.equal(raises.medianUsd, 9_000_000);
  });

  it("refuses a file laid out another way, or too small to be a quarter", () => {
    const files = formDFiles(COUNTED);
    assert.throws(() => summarizeQuarter("2026Q3", { ...files, offerings: files.offerings.replace("TOTALAMOUNTSOLD", "AMOUNT") }), /no TOTALAMOUNTSOLD column/);
    assert.throws(() => summarizeQuarter("2026Q3", { ...files, issuers: files.issuers.replaceAll("\tExample, Inc.", "") }), /don't match its header|no company/);
    assert.throws(() => summarizeQuarter("2026Q3", formDFiles(COUNTED, [])), /too few/);
  });
});

/** Serves the SEC's page and files, and records what was asked for. */
const serveSec = (quarters: readonly string[], broken: readonly string[] = []) => {
  const asked: string[] = [];
  const pathOf = (quarter: string) => `/files/any-folder/form-d-data-sets/${quarter.toLowerCase()}_d${quarter < "2014" ? "_0" : ""}.zip`;
  const serve = async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input);
    asked.push(url);
    if (url === FORM_D_INDEX_URL) {
      return new Response(quarters.map((quarter) => `<a href="${pathOf(quarter)}">${quarter}</a>`).join("") + '<a href="https://elsewhere.example/2027q1_d.zip">x</a>');
    }
    const quarter = quarters.find((candidate) => url === `https://www.sec.gov${pathOf(candidate)}`);
    if (!quarter) return new Response("", { status: 404 });
    return broken.includes(quarter) ? new Response("not a zip") : new Response(new Uint8Array(formDZip(quarter, COUNTED)));
  };
  globalThis.fetch = serve;
  return asked;
};
const POSTED = ["2026Q3", "2026Q2", "2026Q1", "2025Q4", "2025Q3", "2025Q2"];
const NOW = new Date("2026-12-31T02:00:00Z");
const held = async (store: FakeKv) => (await readStoredRaises(store))?.quarters.map((entry) => entry.quarter);

describe("the daily run keeps five quarters", () => {
  it("starts with the two the page compares, then fills in the rest and stops asking", async () => {
    const store = new FakeKv();
    const asked = serveSec(POSTED);
    assert.deepEqual((await refreshStartupRaises({ store, now: NOW })).added, ["2026Q3", "2025Q3"]);
    assert.deepEqual((await refreshStartupRaises({ store, now: NOW })).added, ["2026Q2", "2026Q1"]);
    assert.deepEqual((await refreshStartupRaises({ store, now: NOW })).added, ["2025Q4"]);
    assert.deepEqual(await held(store), ["2026Q3", "2026Q2", "2026Q1", "2025Q4", "2025Q3"]);
    const before = asked.length;
    assert.deepEqual(await refreshStartupRaises({ store, now: NOW }), { ok: true, added: [] });
    assert.equal(asked.length, before);
  });

  it("asks once the next quarter is over, and rolls on when its file is posted", async () => {
    const store = new FakeKv();
    serveSec(POSTED);
    for (let run = 0; run < 3; run += 1) await refreshStartupRaises({ store, now: NOW });
    const january = new Date("2027-01-02T02:00:00Z");
    const asked = serveSec(POSTED);
    assert.deepEqual(await refreshStartupRaises({ store, now: january }), { ok: true, added: [] });
    assert.deepEqual(asked, [FORM_D_INDEX_URL]);
    serveSec(["2026Q4", ...POSTED]);
    assert.deepEqual((await refreshStartupRaises({ store, now: january })).added, ["2026Q4"]);
    assert.deepEqual(await held(store), ["2026Q4", "2026Q3", "2026Q2", "2026Q1", "2025Q4"]);
    assert.equal((await readStoredRaises(store))?.readAt, january.toISOString());
  });

  it("reports a file it can't read and keeps what it had", async () => {
    const store = new FakeKv();
    serveSec(POSTED);
    for (let run = 0; run < 3; run += 1) await refreshStartupRaises({ store, now: NOW });
    serveSec(["2026Q4", ...POSTED], ["2026Q4"]);
    const result = await refreshStartupRaises({ store, now: new Date("2027-01-02T02:00:00Z") });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /2026Q4's Form D file could not be read/);
    assert.equal((await held(store))?.[0], "2026Q3");
  });

  it("does nothing without a store", async () => {
    assert.deepEqual(await refreshStartupRaises({ store: null, now: NOW }), { ok: true, added: [] });
  });
});

it("steps quarters across a year", () => {
  assert.equal(shiftQuarter("2026Q1", -1), "2025Q4");
  assert.equal(shiftQuarter("2026Q3", -4), "2025Q3");
  assert.equal(lastFinishedQuarter(new Date("2026-12-31T23:59:00Z")), "2026Q3");
  assert.equal(lastFinishedQuarter(new Date("2027-01-01T00:00:00Z")), "2026Q4");
});
