import { visibleTextOf } from "./questionMarkup";

/*
 * What a rendered page holds, asked by CSS selector rather than by a regex over its tags, so an
 * assertion says what a reader meets ("the sections are inside the fold") and does not depend on
 * attribute order or on how the markup is wrapped. Bun's HTMLRewriter does the matching.
 */

/** How many elements match. */
export const countOf = (html: string, selector: string): number => {
  let count = 0;
  new HTMLRewriter().on(selector, { element: () => void (count += 1) }).transform(html);
  return count;
};

/** One attribute of every match, decoded, in document order; an element without it is left out. */
export const attributesOf = (html: string, selector: string, name: string): string[] => {
  const values: string[] = [];
  new HTMLRewriter()
    .on(selector, {
      element: (element) => {
        /* An empty attribute reads as null before Bun 1.4, which is what Cloudflare's build runs. */
        if (element.hasAttribute(name)) values.push(visibleTextOf(element.getAttribute(name) ?? ""));
      },
    })
    .transform(html);
  return values;
};

/** The text of every match as a reader sees it, nested elements included and scripts left out. Matches must not nest. */
export const textsOf = (html: string, selector: string): string[] => {
  const texts: string[] = [];
  let unseen = false;
  new HTMLRewriter()
    .on("script, style", {
      element: (element) => {
        unseen = true;
        element.onEndTag(() => void (unseen = false));
      },
    })
    .on(selector, {
      element: () => void texts.push(""),
      text: (chunk) => {
        if (!unseen) texts[texts.length - 1] += chunk.text;
      },
    })
    .transform(html);
  return texts.map((text) => visibleTextOf(text).trim());
};

/** The markup of the first match, its own tag included, for a rule about how it is drawn. */
export const markupOf = (html: string, selector: string): string => {
  const [start, end] = ["<!--start-->", "<!--end-->"];
  let open = false;
  const marked = new HTMLRewriter()
    .on(selector, {
      element: (element) => {
        if (open) return;
        open = true;
        element.before(start, { html: true });
        element.after(end, { html: true });
      },
    })
    .transform(html);
  return marked.split(start)[1]?.split(end)[0] ?? "";
};

/** The selectors in the order their first matches appear; one that matches nothing is left out. */
export const documentOrder = (html: string, selectors: readonly string[]): string[] => {
  const found: string[] = [];
  const rewriter = new HTMLRewriter();
  for (const selector of selectors) {
    rewriter.on(selector, { element: () => void (found.includes(selector) || found.push(selector)) });
  }
  rewriter.transform(html);
  return found;
};
