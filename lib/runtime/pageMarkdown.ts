/**
 * A served page's main content as Markdown, for a client that asks for `text/markdown`.
 *
 * It reads the HTML the page already sends instead of building each page a second time, so every
 * page has a Markdown form and none can say something its page does not.
 */

type PageElement = { tag: string; attributes: Map<string, string>; children: PageNode[] };
type PageNode = string | PageElement;

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** Never content: markup for the browser, links around the site, and controls that do nothing in a text file. */
const SKIPPED_TAGS = new Set(["button", "dialog", "form", "input", "label", "nav", "noscript", "script", "select", "style", "template", "textarea"]);

const BLOCK_TAGS = new Set([
  "article", "aside", "blockquote", "dd", "details", "div", "dl", "dt", "figcaption", "figure", "footer", "h1", "h2", "h3", "h4",
  "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section", "summary", "table", "ul",
]);

const COMMENT_TAG = "#comment";

const isElement = (node: PageNode): node is PageElement => typeof node !== "string";

const NAMED_ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const decodeEntities = (text: string): string =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (match, hex?: string, decimal?: string, name?: string) => {
    if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
    if (decimal) return String.fromCodePoint(Number(decimal));
    return (name && NAMED_ENTITIES[name.toLowerCase()]) || match;
  });

const parsePage = async (html: string): Promise<PageElement> => {
  const root: PageElement = { tag: "#root", attributes: new Map(), children: [] };
  const open: PageElement[] = [root];
  const append = (node: PageNode) => (open.at(-1) ?? root).children.push(node);

  await new HTMLRewriter()
    .on("*", {
      element(element) {
        const node: PageElement = { tag: element.tagName, attributes: new Map(), children: [] };
        for (const [name, value] of element.attributes) node.attributes.set(name, decodeEntities(value));
        append(node);
        if (VOID_TAGS.has(node.tag)) return;
        open.push(node);
        element.onEndTag(() => {
          open.length = Math.max(1, open.lastIndexOf(node));
        });
      },
      comments(comment) {
        append({ tag: COMMENT_TAG, attributes: new Map([["text", comment.text]]), children: [] });
      },
      text(chunk) {
        if (chunk.text) append(chunk.text);
      },
    })
    .transform(new Response(html))
    .text();
  return root;
};

const childElements = (node: PageElement) => node.children.filter(isElement);

const findElement = (node: PageElement, matches: (candidate: PageElement) => boolean): PageElement | null => {
  for (const child of childElements(node)) {
    const found = matches(child) ? child : findElement(child, matches);
    if (found) return found;
  }
  return null;
};

const textOf = (node: PageNode): string => (isElement(node) ? node.children.map(textOf).join("") : node);

/**
 * React sends a page's slower parts after `</main>`, in hidden elements, with a script that moves
 * each one over its placeholder. Nothing runs that script here, so this makes the same moves.
 */
const placeStreamedParts = (root: PageElement) => {
  const parts = new Map<string, PageElement>();
  const moves = new Map<string, string>();
  const collect = (node: PageElement) => {
    const id = node.attributes.get("id");
    if (id?.startsWith("S:") && node.attributes.has("hidden")) parts.set(id, node);
    if (node.tag === "script") {
      /* `$RC` names the placeholder first and the part second; `$RS` the other way round. */
      for (const [, first, second] of textOf(node).matchAll(/\$R[CS]\("([BPS]:[^"]+)","([BPS]:[^"]+)"/g)) {
        if (!first || !second) continue;
        if (first.startsWith("S:")) moves.set(second, first);
        else moves.set(first, second);
      }
    }
    childElements(node).forEach(collect);
  };
  collect(root);

  const place = (node: PageElement) => {
    const placed: PageNode[] = [];
    /* Inside a boundary whose content arrived, what is left up to its closing mark is the loading state. */
    let loadingDepth = 0;
    for (const child of node.children) {
      const mark = isElement(child) && child.tag === COMMENT_TAG ? child.attributes.get("text") : undefined;
      if (loadingDepth > 0) {
        if (mark === "/$") loadingDepth -= 1;
        else if (mark?.startsWith("$")) loadingDepth += 1;
        continue;
      }
      if (mark !== undefined) continue;
      const placeholder = isElement(child) && child.tag === "template" ? child.attributes.get("id") : undefined;
      const part = placeholder ? parts.get(moves.get(placeholder) ?? "") : undefined;
      if (!placeholder || !part) {
        placed.push(child);
        if (isElement(child)) place(child);
        continue;
      }
      place(part);
      placed.push(...part.children);
      if (placeholder.startsWith("B:")) loadingDepth = 1;
    }
    node.children = placed;
  };
  place(root);
};

const isSkipped = (node: PageElement) =>
  SKIPPED_TAGS.has(node.tag) ||
  node.attributes.has("hidden") ||
  node.attributes.get("aria-hidden") === "true" ||
  /* The page's own contents list, "On this page". */
  (node.tag === "aside" && findElement(node, ({ tag }) => tag === "nav") !== null);

const collapse = (text: string) => text.replace(/\s+/g, " ");

const renderInline = (nodes: readonly PageNode[], baseUrl: string): string => {
  let output = "";
  let previousWasElement = false;
  for (const node of nodes) {
    const text = isElement(node) ? renderInlineElement(node, baseUrl) : collapse(decodeEntities(node));
    if (!text) continue;
    /* The page sets an element apart from its neighbours with CSS; as text they would run together. */
    const meetsElement = previousWasElement || isElement(node);
    if (output && meetsElement && !/[\s([{$+\-–—/“‘"'#]$/.test(output) && !/^[\s.,;:!?%)\]}’”'"/–—-]/.test(text)) output += " ";
    output += text;
    previousWasElement = isElement(node);
  }
  return output;
};

const wrap = (text: string, mark: string) => {
  const trimmed = text.trim();
  return trimmed ? text.replace(trimmed, () => `${mark}${trimmed}${mark}`) : text;
};

const renderInlineElement = (node: PageElement, baseUrl: string): string => {
  if (isSkipped(node)) return "";
  if (node.tag === "br") return " ";
  /* A drawing or a picture is its label. */
  if (node.tag === "svg") return node.attributes.get("aria-label") ?? "";
  if (node.tag === "img") return node.attributes.get("alt") ?? "";
  const text = renderInline(node.children, baseUrl);
  if (node.tag === "strong" || node.tag === "b") return wrap(text, "**");
  if (node.tag === "code") return wrap(text, "`");
  const href = node.attributes.get("href");
  if (node.tag !== "a" || !href || href.startsWith("#") || !text.trim()) return text;
  return `[${text.trim().replace(/\*\*/g, "")}](${new URL(href, baseUrl).toString()})`;
};

const indent = (text: string) => text.replace(/\n(?!\n)/g, "\n  ");

const renderList = (node: PageElement, baseUrl: string): string[] => {
  const ordered = node.tag === "ol";
  const items = childElements(node)
    .filter((item) => item.tag === "li" && !isSkipped(item))
    .map((item) => renderBlocks(item.children, baseUrl))
    .filter((blocks) => blocks.length > 0)
    /* A step that prints its own number would be numbered twice. */
    .map((blocks, index) => `${ordered ? `${index + 1}.` : "-"} ${indent(blocks.join("\n")).replace(/^\d+\.\s+/, "")}`);
  return items.length > 0 ? [items.join("\n")] : [];
};

const renderTable = (node: PageElement, baseUrl: string): string[] => {
  const caption = findElement(node, ({ tag }) => tag === "caption");
  const rows: string[][] = [];
  const collect = (parent: PageElement) => {
    for (const child of childElements(parent)) {
      if (isSkipped(child)) continue;
      if (child.tag !== "tr") {
        collect(child);
        continue;
      }
      rows.push(
        childElements(child)
          .filter(({ tag }) => tag === "td" || tag === "th")
          .map((cell) => renderInline(cell.children, baseUrl).trim().replace(/\|/g, "\\|")),
      );
    }
  };
  collect(node);
  const [header, ...body] = rows;
  if (!header) return [];
  const line = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;
  const table = [line(header), line(header.map(() => "---")), ...body.map(line)].join("\n");
  const title = caption ? renderInline(caption.children, baseUrl).trim() : "";
  return title ? [title, table] : [table];
};

const renderBlock = (node: PageElement, baseUrl: string): string[] => {
  if (isSkipped(node)) return [];
  if (node.tag === "ul" || node.tag === "ol") return renderList(node, baseUrl);
  if (node.tag === "table") return renderTable(node, baseUrl);
  const level = /^h([1-6])$/.exec(node.tag)?.[1];
  if (level || node.tag === "summary" || node.tag === "dt") {
    const text = renderInline(node.children, baseUrl).trim();
    if (!text) return [];
    return [level ? `${"#".repeat(Number(level))} ${text}` : `**${text.replace(/\*\*/g, "")}**`];
  }
  if (node.tag === "pre") return [`\`\`\`\n${decodeEntities(textOf(node)).trim()}\n\`\`\``];
  const blocks = renderBlocks(node.children, baseUrl);
  return node.tag === "blockquote" ? [blocks.join("\n\n").replace(/^/gm, "> ")] : blocks;
};

const holdsBlock = (node: PageNode): boolean =>
  isElement(node) && !isSkipped(node) && node.tag !== "a" && (BLOCK_TAGS.has(node.tag) || node.children.some(holdsBlock));

const renderBlocks = (nodes: readonly PageNode[], baseUrl: string): string[] => {
  const blocks: string[] = [];
  let run: PageNode[] = [];
  const endRun = () => {
    const text = renderInline(run, baseUrl).trim();
    if (text) blocks.push(text);
    run = [];
  };
  for (const node of nodes) {
    if (!isElement(node) || !holdsBlock(node)) {
      run.push(node);
      continue;
    }
    endRun();
    blocks.push(...renderBlock(node, baseUrl));
  }
  endRun();
  return blocks;
};

/** The page's `<main>` as Markdown under its title and address, or null for HTML that has none. */
export const pageToMarkdown = async (html: string, pageUrl: string): Promise<string | null> => {
  const root = await parsePage(html);
  placeStreamedParts(root);
  const main = findElement(root, ({ tag }) => tag === "main");
  if (!main) return null;
  const named = (tag: string, attribute: string, value: string, read: string) =>
    findElement(root, (node) => node.tag === tag && node.attributes.get(attribute) === value)?.attributes.get(read);
  const title = findElement(root, ({ tag }) => tag === "title");
  const url = named("link", "rel", "canonical", "href") ?? pageUrl;
  const description = named("meta", "name", "description", "content");
  const about = [
    ...(title ? [`title: ${JSON.stringify(decodeEntities(textOf(title)))}`] : []),
    `url: ${JSON.stringify(url)}`,
    ...(description ? [`description: ${JSON.stringify(description)}`] : []),
  ];
  return [`---\n${about.join("\n")}\n---`, ...renderBlocks(main.children, pageUrl)].join("\n\n");
};
