import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { checkRepeatedPages } from "../../lib/copy/repeatedPages";
import { runWithRequestContext } from "../../lib/runtime/requestContext";
import { FakeKv } from "../fixtures/fakeKv";

const NUMBER_WORDS = ["alpha", "bravo", "cedar", "delta", "ember", "fjord", "grove", "haven", "inlet", "jetty", "knoll", "ledge"];
/** Twelve sentences no other topic shares. */
const article = (topic: string) => NUMBER_WORDS.map((word) => `The ${topic} plan covers the ${word} case for a small company.`);
const page = (sentences: string[]) =>
  `<html><body><header><p>Every page opens with this same sentence about the site.</p></header><main>${sentences.map((text) => `<p>${text}</p>`).join("")}</main></body></html>`;

const serve = (pages: Record<string, string[] | number>) => async (path: string) => {
  const found = pages[path];
  if (typeof found === "number") return new Response("", { status: found });
  return found ? new Response(page(found)) : new Response("", { status: 404 });
};

/** Each distinct sentence gets its own direction, except that "firm" and "company" mean the same. */
const embed = async (sentences: readonly string[]) => {
  const meanings = [...new Set(sentences.map((text) => text.replaceAll("firm", "company")))];
  return sentences.map((text) => meanings.map((meaning) => (meaning === text.replaceAll("firm", "company") ? 1 : 0)));
};

const hiring = article("hiring");
const runway = article("runway");

describe("pages that repeat each other", () => {
  it("passes pages that share a few sentences", async () => {
    const pages = { "/a": hiring, "/b": [...runway, ...hiring.slice(0, 3)] };
    assert.deepEqual(await checkRepeatedPages({ paths: Object.keys(pages), serve: serve(pages), embed, kv: new FakeKv() }), { ok: true });
  });

  it("names a page that says what another says in different words, once", async () => {
    const kv = new FakeKv();
    const reworded = hiring.slice(0, 9).map((text) => text.replace("company", "firm"));
    const pages = { "/old": hiring, "/new": [...reworded, ...runway.slice(0, 1)], "/other": runway };
    const check = () => checkRepeatedPages({ paths: Object.keys(pages), serve: serve(pages), embed, kv });
    const { ok, error = "" } = await check();
    assert.equal(ok, false);
    assert.match(error, /^Two pages say mostly the same thing: 90% of \/new is also on \/old\./);
    assert.deepEqual(await check(), { ok: true }, "the same pair was mailed twice");
  });

  it("leaves out a block that many pages carry, and still finds a copy underneath it", async () => {
    const weekly = Array.from({ length: 30 }, (_, index) => `This week's reading has a ${NUMBER_WORDS[index % 12]} line of kind ${"x".repeat(index + 1)} on it.`);
    const answers = { "/hire": [...weekly, ...hiring], "/runway": [...weekly, ...runway], "/raise": [...weekly, ...article("raising")], "/spend": [...weekly, ...article("spending")] };
    const check = (pages: Record<string, string[]>) => checkRepeatedPages({ paths: Object.keys(pages), serve: serve(pages), embed, kv: new FakeKv() });
    assert.deepEqual(await check(answers), { ok: true }, "the shared block was read as each page's own copy");
    const { error = "" } = await check({ ...answers, "/hire-again": [...weekly, ...hiring] });
    assert.match(error, /^Two pages say mostly the same thing: 100% of \/hire is also on \/hire-again\./);
  });

  it("leaves out templated pages, redirects and pages with next to nothing on them", async () => {
    const pages = { "/a": hiring, "/b": runway, "/companies/x": hiring, "/brief/2026-w50": hiring, "/moved": 308, "/form": hiring.slice(0, 2) };
    assert.deepEqual(await checkRepeatedPages({ paths: Object.keys(pages), serve: serve(pages), embed, kv: new FakeKv() }), { ok: true });
  });

  it("says so when it could not read enough pages to compare", async () => {
    const pages = { "/a": hiring, "/b": 500 };
    const { error } = await checkRepeatedPages({ paths: Object.keys(pages), serve: serve(pages), embed, kv: new FakeKv() });
    assert.match(error ?? "", /Only 1 of 2 pages could be read/);
  });

  it("asks Workers AI in batches and refuses an answer it does not know", async () => {
    const pages = { "/a": hiring, "/b": runway };
    const asked: number[] = [];
    const AI = {
      run: async (model: string, { input }: { input: string[] }) => {
        assert.equal(model, "@cf/google/embeddinggemma-2");
        asked.push(input.length);
        const vectors = await embed(input);
        /* Out of order on purpose: the answer carries each vector's place. */
        return { data: vectors.map((embedding, index) => ({ index, embedding })).reverse() };
      },
    };
    const run = (env: Record<string, unknown>) =>
      runWithRequestContext({ env }, () => checkRepeatedPages({ paths: Object.keys(pages), serve: serve(pages), kv: new FakeKv() }));
    assert.deepEqual(await run({ AI }), { ok: true });
    assert.deepEqual(asked, [24]);
    await assert.rejects(run({ AI: { run: async () => ({ data: [] }) } }), /shape this check does not know/);
    await assert.rejects(run({}), /not connected/);
  });
});
