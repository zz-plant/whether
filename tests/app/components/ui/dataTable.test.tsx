import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "../../../../app/components/ui/dataTable";

/*
 * The shared table parts (packages/ui/src/dataTable.tsx, imported through app/components/ui/dataTable.tsx). Sixteen tables
 * hand-built their markup until 2026-12-16; these pin what the parts guarantee
 * every one of them: the caption first, a scope on every head cell, the
 * screen-reader table hidden by its wrapper, and no class a caller did not ask for.
 */
const render = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

const sample = (props: Partial<Parameters<typeof DataTable>[0]> = {}) => (
  <DataTable caption="Two months" {...props}>
    <colgroup>
      <col />
      <col />
    </colgroup>
    <DataTableHead rule="hairline" stack={props.stack}>
      <DataTableColumnHeader>Month</DataTableColumnHeader>
      <DataTableColumnHeader align="end">Score</DataTableColumnHeader>
    </DataTableHead>
    <DataTableBody stack={props.stack}>
      <DataTableRow rule="hairline">
        <DataTableRowHeader>Jan</DataTableRowHeader>
        <DataTableCell align="end" figures="tabular">
          41
        </DataTableCell>
      </DataTableRow>
    </DataTableBody>
  </DataTable>
);

describe("DataTable", () => {
  it("sets the caption first, ahead of the column group, as HTML requires", () => {
    const html = render(sample());
    assert.match(html, /^<table><caption class="sr-only">Two months<\/caption><colgroup>/);
  });

  it("gives every head cell its scope", () => {
    const html = render(sample());
    assert.match(html, /<th scope="col">Month<\/th><th scope="col" class="text-right">Score<\/th>/);
    assert.match(html, /<th scope="row">Jan<\/th>/);
  });

  it("aligns figures with the named alignment and numerals", () => {
    const html = render(sample());
    assert.match(html, /<td class="text-right tabular-nums">41<\/td>/);
  });

  it("draws the named rules on the header row and the body rows", () => {
    const html = render(sample());
    assert.match(html, /<thead><tr class="border-b border-\[color:var\(--border-subtle\)\] text-slate-400">/);
    assert.match(html, /<tbody><tr class="border-b border-\[color:var\(--border-faint\)\] last:border-0">/);
  });

  it("writes no class attribute where no class was asked for", () => {
    const html = render(
      <DataTable>
        <DataTableBody>
          <DataTableRow>
            <DataTableCell>1</DataTableCell>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );
    assert.equal(html, "<table><tbody><tr><td>1</td></tr></tbody></table>");
  });

  it("wraps the table in its scroll container, with the caller's classes after", () => {
    assert.match(render(sample({ scroll: "x", wrapperClassName: "mt-3" })), /^<div class="overflow-x-auto mt-3"><table>/);
    assert.match(render(sample({ scroll: "x-from-md" })), /^<div class="md:overflow-x-auto overscroll-x-contain"><table>/);
    assert.match(render(sample({ scroll: "both" })), /^<div class="overflow-auto overscroll-contain"><table>/);
  });

  it("hides a screen-reader table with its wrapper, never with sr-only on the table", () => {
    const html = render(sample({ screenReaderOnly: true, scroll: "x" }));
    assert.match(html, /^<div class="sr-only"><table><caption>Two months<\/caption>/);
    assert.doesNotMatch(html, /<table[^>]*class=/);
  });

  it("stacks below md when the table, its head and its body all say so", () => {
    const html = render(sample({ stack: true, variant: "ledger", className: "text-sm" }));
    assert.match(html, /^<table class="w-full border-collapse text-left max-md:block text-sm">/);
    assert.match(html, /<thead class="max-md:hidden">/);
    assert.match(html, /<tbody class="max-md:block">/);
  });

  it("passes the caller's attributes through to the table", () => {
    const html = render(
      <DataTable data-testid="what-changed-table" id="signals">
        <DataTableBody />
      </DataTable>,
    );
    assert.equal(html, '<table data-testid="what-changed-table" id="signals"><tbody></tbody></table>');
  });
});

/* Every table in the app is drawn with these parts, so none can drift back to a
   hand-built frame without its caption order or scopes. */
describe("tables in the app", () => {
  const root = "app";
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith(".tsx")) files.push(path);
    }
  };
  walk(root);
  walk("packages/ui");

  it("draw no <table> outside the shared parts", () => {
    const handBuilt = files
      .filter((path) => path !== join("packages", "ui", "src", "dataTable.tsx"))
      .filter((path) => /<table\b/.test(readFileSync(path, "utf8")));
    assert.deepEqual(handBuilt, []);
  });
});
