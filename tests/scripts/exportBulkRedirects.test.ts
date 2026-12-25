import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "bun:test";
import { buildBulkRedirectsCsv, type NextRedirectEntry } from "../../scripts/export-bulk-redirects";

const require = createRequire(import.meta.url);

describe("Cloudflare Bulk Redirects CSV exporter", () => {
  it("exports static and wildcard-prefix redirects and skips conditional or parameterized rules", () => {
    const entries: NextRedirectEntry[] = [
      { source: "/pricing", destination: "/about", permanent: true },
      { source: "/solutions/:path*", destination: "/resources#more-tools", permanent: true },
      { source: "/evidence/:path*", destination: "/signals/:path*", permanent: true },
      { source: "/resolve", has: [{ type: "query", key: "stage" }], destination: "/resources#more-tools", permanent: true },
      { source: "/guides/:stakeholder", destination: "/resources?stakeholder=:stakeholder#more-tools", permanent: true },
    ];

    const result = buildBulkRedirectsCsv(entries, { origin: "https://example.test/" });
    assert.equal(result.exportedCount, 3);
    assert.equal(result.skipped.length, 2);

    const lines = result.csv.trim().split("\n");
    assert.equal(
      lines[0],
      "source_url,target_url,status_code,preserve_query_string,include_subdomains,subpath_matching,preserve_path_suffix",
    );
    assert.equal(lines[1], "https://example.test/pricing,https://example.test/about,308,TRUE,FALSE,FALSE,FALSE");
    assert.equal(lines[2], "https://example.test/solutions,https://example.test/resources#more-tools,308,TRUE,FALSE,TRUE,FALSE");
    assert.equal(lines[3], "https://example.test/evidence,https://example.test/signals,308,TRUE,FALSE,TRUE,TRUE");
  });

  it("exports the majority of next.config.js redirectEntries cleanly", () => {
    const isNextRedirectEntry = (entry: unknown): entry is NextRedirectEntry =>
      typeof entry === "object" &&
      entry !== null &&
      typeof Reflect.get(entry, "source") === "string" &&
      typeof Reflect.get(entry, "destination") === "string";

    const nextConfigModule: unknown = require("../../next.config.js");
    let redirectEntries: NextRedirectEntry[] = [];
    if (typeof nextConfigModule === "object" && nextConfigModule !== null) {
      const value: unknown = Reflect.get(nextConfigModule, "redirectEntries");
      if (Array.isArray(value)) {
        redirectEntries = value.filter(isNextRedirectEntry);
      }
    }
    const result = buildBulkRedirectsCsv(redirectEntries);
    assert.ok(result.exportedCount >= 60, `expected >= 60 static bulk redirects, got ${result.exportedCount}`);
    assert.equal(result.exportedCount + result.skipped.length, redirectEntries.length);
  });
});
