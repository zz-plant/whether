import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { Suspense, use, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { pageToMarkdown } from "../../../lib/runtime/pageMarkdown";

const PAGE_URL = "https://whether.work/signals";

/** The page's Markdown under its opening block of title, address and description. */
const contentOf = async (html: string) => {
  const markdown = await pageToMarkdown(html, PAGE_URL);
  assert.ok(markdown);
  return markdown.replace(/^---\n[\s\S]*?\n---\n\n/, "");
};
const convert = (main: string) => contentOf(`<html><body><main>${main}</main></body></html>`);

describe("a page as Markdown", () => {
  it("opens on the title, the canonical address and the description", async () => {
    const markdown = await pageToMarkdown(
      '<html><head><title>Startups &amp; rates | Whether</title><link rel="canonical" href="https://whether.work/signals"><meta name="description" content="What &quot;Stormy&quot; means."></head><body><main><p>Hi</p></main></body></html>',
      `${PAGE_URL}?focus=growth`,
    );
    assert.equal(
      markdown,
      '---\ntitle: "Startups & rates | Whether"\nurl: "https://whether.work/signals"\ndescription: "What \\"Stormy\\" means."\n---\n\nHi',
    );
  });

  it("keeps headings, links, lists and tables", async () => {
    assert.equal(
      await convert(
        '<h2>Rates</h2><p>See <a href="/history/2018">2018</a> or <a href="#top">the top</a>.</p><ul><li>One<ul><li>Inside</li></ul></li><li><p>Two</p></li></ul><ol><li>1. First</li><li>Second</li></ol>' +
          "<table><caption>Areas</caption><thead><tr><th>Area</th><th>Rule</th></tr></thead><tbody><tr><td>Hiring</td><td>A | B</td></tr></tbody></table>",
      ),
      "## Rates\n\nSee [2018](https://whether.work/history/2018) or the top.\n\n- One\n  - Inside\n- Two\n\n1. First\n2. Second\n\nAreas\n\n| Area | Rule |\n| --- | --- |\n| Hiring | A \\| B |",
    );
  });

  it("sets apart what the page sets apart with CSS", async () => {
    assert.equal(await convert("<ul><li><span>10-year rate</span><strong>2.69</strong>%</li></ul>"), "- 10-year rate **2.69**%");
    assert.equal(await convert("<p><span>Pause if</span>Funding pressure (<b>32</b>) rises, or <i>it</i>'s late.</p>"), "Pause if Funding pressure (**32**) rises, or it's late.");
  });

  it("leaves out navigation, controls and hidden markup, and reads a drawing by its label", async () => {
    assert.equal(
      await convert(
        '<nav><a href="/">Home</a></nav><aside><p>On this page</p><nav><a href="#a">A</a></nav></aside><button>Copy</button><form><label>Email</label><input></form><div hidden>Later</div><span aria-hidden="true">•</span><script>var a = "<p>no</p>";</script>' +
          '<svg role="img" aria-label="Funding pressure over 12 months"><title>x</title><text>90</text></svg><details><summary>How it works</summary><p>Like this.</p></details>',
      ),
      "Funding pressure over 12 months\n\n**How it works**\n\nLike this.",
    );
  });

  it("says when there is no page to convert", async () => {
    assert.equal(await pageToMarkdown("<html><body><p>Embed</p></body></html>", PAGE_URL), null);
  });
});

/* Streamed by the installed React, because every page is: a part that is late arrives after
   </main> with a script to move it, and its loading state stays in its place until then. An
   upgrade that changes how React marks those parts fails here. */
describe("a page React streams", () => {
  const later = (text: string, ms: number) => new Promise<string>((resolve) => setTimeout(() => resolve(text), ms));
  const Late = ({ text, children }: { text: Promise<string>; children?: ReactNode }) => (
    <section>
      <p>{use(text)}</p>
      {children}
    </section>
  );

  it("puts each late part where the page shows it, without its loading state", async () => {
    const outer = later("Outer, late.", 5);
    const inner = later("Inner, later.", 25);
    const last = later("Last, latest.", 45);
    const stream = await renderToReadableStream(
      <html lang="en">
        <body>
          <Suspense fallback={<p>Loading the page</p>}>
            <main>
              <h1>Title</h1>
              <Suspense fallback={<p>Loading outer</p>}>
                <Late text={outer}>
                  <Suspense fallback={<p>Loading inner</p>}>
                    <Late text={inner} />
                  </Suspense>
                </Late>
              </Suspense>
              <p>Between.</p>
              <Suspense fallback={<p>Loading last</p>}>
                <Late text={last} />
              </Suspense>
              <p>End.</p>
            </main>
          </Suspense>
        </body>
      </html>,
    );
    const html = await new Response(stream).text();
    assert.ok(html.indexOf("Last, latest.") > html.indexOf("</main>"), "the fixture really streams");
    assert.equal(await contentOf(html), "# Title\n\nOuter, late.\n\nInner, later.\n\nBetween.\n\nLast, latest.\n\nEnd.");
  });

  it("joins the pieces of one part that arrive separately", async () => {
    const texts = [later("First piece.", 5), later("Second piece.", 15), later("Third piece.", 25)];
    const stream = await renderToReadableStream(
      <html lang="en">
        <body>
          <Suspense fallback={<p>Loading</p>}>
            <main>{texts.map((text, index) => <Late key={index} text={text} />)}</main>
          </Suspense>
        </body>
      </html>,
    );
    const html = await new Response(stream).text();
    assert.match(html, /\$RS\(/, "the fixture sends pieces");
    assert.equal(await contentOf(html), "First piece.\n\nSecond piece.\n\nThird piece.");
  });
});
