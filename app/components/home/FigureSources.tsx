"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { findFigures, resolveFigure, type FigureFacts, type FigureSource } from "../../../lib/report/figureSources";
import { DataTable, DataTableBody, DataTableCell, DataTableColumnHeader, DataTableHead, DataTableRow, DataTableRowHeader } from "../../../packages/ui/src/dataTable";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../../../packages/ui/src/dialog";

/**
 * Point at a number on the brief and see where it came from and when (2026-12-22). With a
 * pointer it opens beside the figure; on a touch screen a tap on one does, unless the figure is
 * inside a link or a button, whose press is its own. The dialog lists every figure on the page
 * with the same answer, for a keyboard, a screen reader and those.
 *
 * Nothing on the page is marked up for it: the figure is read from the text under the pointer
 * (`resolveFigure`), and one with no certain source stays quiet.
 */
type Found = { token: string; range: Range; source: FigureSource };

const BLOCK = "p, li, dt, dd, td, th, figcaption, button, a, h1, h2, h3, summary, label, div";
const PRESSED = "a, button, summary, input, select, textarea, label, [role=button]";
const SKIP = "script, style, time, input, textarea, [data-area-number], [data-area-pager], [data-figure-card]";

/* A block's words with a space between its parts, and where this text node starts in them. */
const wordsAround = (node: Text) => {
  const block = node.parentElement?.closest(BLOCK) ?? node.parentElement;
  if (!block) return null;
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let text = "";
  let at = 0;
  let parent: Node | null = null;
  while (walker.nextNode()) {
    const next = walker.currentNode;
    if (parent && next.parentNode !== parent) text += " ";
    parent = next.parentNode;
    if (next === node) at = text.length;
    text += next.nodeValue ?? "";
  }
  return { text, at, block };
};

const readFigure = (node: Text, start: number, end: number, facts: FigureFacts): Found | null => {
  if (node.parentElement?.closest(SKIP)) return null;
  const words = wordsAround(node);
  if (!words) return null;
  const token = node.data.slice(start, end);
  const figure = node.parentElement?.closest("figure, section, li, [aria-label]");
  const source = resolveFigure({
    text: words.text,
    start: words.at + start,
    end: words.at + end,
    signal: words.block.closest("[data-signal]")?.getAttribute("data-signal"),
    around: `${figure?.getAttribute("aria-label") ?? ""} ${figure?.textContent ?? ""}`,
    record: words.block.closest("[data-page-section=record], [data-record-count]") !== null,
  }, facts);
  if (!source) return null;
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  return { token, range, source };
};

const figuresIn = (node: Text) => (/\d/.test(node.data) ? findFigures(node.data) : []);

const caretAt = (x: number, y: number): { node: Node; offset: number } | null => {
  if (document.caretPositionFromPoint) {
    const caret = document.caretPositionFromPoint(x, y);
    return caret ? { node: caret.offsetNode, offset: caret.offset } : null;
  }
  const range = document.caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
};

const isOver = (range: Range, x: number, y: number) =>
  [...range.getClientRects()].some((box) => x >= box.left - 3 && x <= box.right + 3 && y >= box.top - 2 && y <= box.bottom + 2);

const figureAt = (x: number, y: number, facts: FigureFacts): Found | null => {
  const caret = caretAt(x, y);
  if (!(caret?.node instanceof Text) || !caret.node.parentElement?.closest("main")) return null;
  const { node, offset } = caret;
  const hit = figuresIn(node).find((figure) => offset >= figure.start && offset <= figure.end);
  const found = hit ? readFigure(node, hit.start, hit.end, facts) : null;
  return found && isOver(found.range, x, y) ? found : null;
};

/** Every figure on the page with a source, in the page's order; figures with one answer share a row. */
const listFigures = (facts: FigureFacts) => {
  const main = document.querySelector("main");
  const rows = new Map<string, { tokens: Set<string>; source: FigureSource }>();
  if (!main) return [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!(node instanceof Text)) continue;
    for (const { start, end } of figuresIn(node)) {
      const found = readFigure(node, start, end, facts);
      if (!found) continue;
      const key = Object.values(found.source).join("|");
      const row = rows.get(key) ?? { tokens: new Set<string>(), source: found.source };
      rows.set(key, { ...row, tokens: row.tokens.add(found.token) });
    }
  }
  return [...rows.values()];
};

const SourceName = ({ source }: { source: FigureSource }) =>
  source.href ? <a href={source.href} className="underline underline-offset-4">{source.source}</a> : <>{source.source}</>;

const MARK = "figure-source";

export function FigureSources({ facts }: { facts: FigureFacts }) {
  const [shown, setShown] = useState<Found | null>(null);
  const [rows, setRows] = useState<ReturnType<typeof listFigures>>([]);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer = 0;
    let current: Found | null = null;
    const show = (found: Found | null, wait: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        current = found;
        setShown(found);
      }, wait);
    };
    const same = (found: Found | null) => found !== null && current !== null && found.range.startContainer === current.range.startContainer && found.range.startOffset === current.range.startOffset;
    const handleMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.buttons > 0) return;
      if (event.target instanceof Node && card.current?.contains(event.target)) return window.clearTimeout(timer);
      const found = figureAt(event.clientX, event.clientY, facts);
      if (same(found)) return window.clearTimeout(timer);
      if (found) show(found, current ? 60 : 180);
      else if (current) show(null, 260);
      else window.clearTimeout(timer);
    };
    const handleClick = (event: MouseEvent) => {
      const { target } = event;
      if (!(target instanceof Element) || card.current?.contains(target)) return;
      show(target.closest(PRESSED) ? null : figureAt(event.clientX, event.clientY, facts), 0);
    };
    const handleKey = (event: KeyboardEvent) => event.key === "Escape" && current && show(null, 0);
    const handleScroll = () => current && show(null, 0);
    document.addEventListener("pointermove", handleMove, { passive: true });
    document.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointermove", handleMove);
      document.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll, { capture: true });
    };
  }, [facts]);

  /* The card sits over the figure, or under it where there is no room, and the figure is marked. */
  useEffect(() => {
    const box = card.current;
    if (!shown || !box) return;
    const at = shown.range.getBoundingClientRect();
    const own = box.getBoundingClientRect();
    const above = at.top - own.height - 8;
    box.style.left = `${Math.max(8, Math.min(at.left, document.documentElement.clientWidth - own.width - 8))}px`;
    box.style.top = `${above > 56 ? above : at.bottom + 8}px`;
    if (typeof Highlight === "undefined" || !CSS.highlights) return;
    CSS.highlights.set(MARK, new Highlight(shown.range));
    return () => void CSS.highlights.delete(MARK);
  }, [shown]);

  return (
    <div className="mt-4">
      <Dialog onOpenChange={(open) => open && setRows(listFigures(facts))}>
        <DialogTrigger className="weather-hit text-fluid-sm underline underline-offset-4">Every number’s source</DialogTrigger>
        <DialogContent className="max-h-[85svh] grid-rows-[auto_auto_minmax(0,1fr)] sm:max-w-3xl">
          <DialogTitle>Where every number comes from</DialogTitle>
          <DialogDescription>Point at a number on the page, or tap it on a phone, to see its line here.</DialogDescription>
          <DataTable scroll="both" variant="ledger" caption="Each number on this page, its source and its date">
            <DataTableHead rowClassName="text-fluid-nano">
              <DataTableColumnHeader className="w-[8.5rem] py-2 pr-3">Number</DataTableColumnHeader>
              <DataTableColumnHeader className="py-2 pr-3">What it is</DataTableColumnHeader>
              <DataTableColumnHeader className="py-2 pr-3">Source</DataTableColumnHeader>
              <DataTableColumnHeader className="py-2">When</DataTableColumnHeader>
            </DataTableHead>
            <DataTableBody>
              {rows.map(({ tokens, source }) => (
                <DataTableRow key={Object.values(source).join("|")} className="border-t border-[color:var(--border-subtle)] align-top">
                  <DataTableRowHeader className="py-2 pr-3 font-semibold tabular-nums">{[...tokens].join(", ")}</DataTableRowHeader>
                  <DataTableCell className="py-2 pr-3">{source.what}</DataTableCell>
                  <DataTableCell className="py-2 pr-3"><SourceName source={source} /></DataTableCell>
                  <DataTableCell className="py-2">{source.when}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        </DialogContent>
      </Dialog>
      {/* On the body: a block of the page that is its own container would shift a fixed box in it. */}
      {shown ? createPortal(
        <div ref={card} data-figure-card>
          <p data-figure-value>{shown.token}</p>
          <p data-figure-what>{shown.source.what}</p>
          <p><SourceName source={shown.source} /></p>
          <p>{shown.source.when}</p>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
