import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FakeKv } from "../../fixtures/fakeKv";
import { mountRouter } from "../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter("/signals");

const { buildSignalsPageModel, focusLabelByTab } = await import("../../../app/signals/evidencePageModel");
const { signalsEvidenceSections } = await import("../../../app/signals/components/evidencePageBody");
const { DecisionAnswerPageContent } = await import("../../../app/answers/decisionAnswerPageContent");

const previousBinding = Object.getOwnPropertyDescriptor(globalThis, "WHETHER_DURABLE_KV");
afterEach(() => {
  if (previousBinding) Object.defineProperty(globalThis, "WHETHER_DURABLE_KV", previousBinding);
  else Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
});

const quarter = (name: string, companies: number) => ({
  quarter: name,
  companies,
  medianUsd: 4_000_000,
  bySize: { from1m: companies - 30, from5m: 20, from20m: 7, from100m: 3 },
});
const bindStore = (seeded: boolean) => {
  const store = new FakeKv();
  if (seeded) {
    store.entries.set("startup-raises:v1", JSON.stringify({
      readAt: "2026-12-31T02:00:00.000Z",
      quarters: [quarter("2026Q3", 1012), quarter("2025Q3", 1204)],
    }));
  }
  Object.assign(globalThis, { WHETHER_DURABLE_KV: store });
};
const QUESTION = "Are startups raising money right now?";

const readSignals = async (searchParams?: Record<string, string>) => {
  const model = await buildSignalsPageModel(searchParams);
  const html = renderToStaticMarkup(<>{signalsEvidenceSections({ model, focusLabelByTab, searchParams })}</>);
  return { html, links: model.sectionLinks.map((link) => link.href), markup: JSON.stringify(model.structuredData) };
};
const readAnswer = async (slug: string) =>
  renderToStaticMarkup(await DecisionAnswerPageContent({ slug, route: `/answers/${slug}` }));

describe("what startups are raising, where it is printed", () => {
  it("follows how the scores are worked out on /signals, in the outline and the markup too", async () => {
    bindStore(true);
    const { html, links, markup } = await readSignals();
    const order = ["formula-reference", "startup-raises", "source-board"].map((id) => html.indexOf(`id="${id}"`));
    assert.ok(order.every((at) => at !== -1), String(order));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.ok(links.includes("#startup-raises"));
    assert.ok(markup.includes(QUESTION));
    /* The section's description is the answer, so the block under it doesn't say it again. */
    assert.equal(html.split("Yes, but fewer than a year ago.").length - 1, 1);
  });

  it("is left out of a past month, and of the page until there are filings to show", async () => {
    bindStore(true);
    const past = await readSignals({ month: "3", year: "2020" });
    assert.ok(!past.html.includes(QUESTION));
    bindStore(false);
    const empty = await readSignals();
    assert.ok(!empty.html.includes(QUESTION) && !empty.links.includes("#startup-raises") && !empty.markup.includes(QUESTION));
  });

  it("is on the answer about whether to raise, below the answer, and on no other", async () => {
    bindStore(true);
    const html = await readAnswer("should-startups-raise-capital-now");
    assert.ok(html.indexOf(QUESTION) > html.indexOf("<h1"));
    assert.ok(html.includes("Yes, but fewer than a year ago."));
    assert.ok(!(await readAnswer("should-we-raise-a-series-a-now")).includes(QUESTION));
    bindStore(false);
    assert.ok(!(await readAnswer("should-startups-raise-capital-now")).includes(QUESTION));
  });
});
