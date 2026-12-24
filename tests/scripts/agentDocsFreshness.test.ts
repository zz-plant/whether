import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkAgentDocs } from "../../scripts/check-agent-docs.ts";

const write = (root: string, file: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};

describe("agent docs freshness", () => {
  it("holds this repo's agent docs to the scripts and files they name", () => {
    const result = checkAgentDocs({ repoRoot: process.cwd() });
    assert.deepEqual(result.failures, []);
    assert.ok(result.checked >= 10);
  });

  it("names a missing script, a broken link and an unindexed guide", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "whether-agent-docs-"));

    try {
      write(root, "package.json", JSON.stringify({ scripts: { test: "bun test" } }));
      write(root, "AGENTS.md", "Run `bun run missing` and read [gone](docs/gone.md).\n");
      write(root, "docs/agents/README.md", "# Guides\n");
      write(root, "docs/agents/orphan.md", "# Orphan\n");

      const { failures } = checkAgentDocs({ repoRoot: root });

      assert.ok(failures.some((failure) => failure.includes("missing package script: bun run missing")));
      assert.ok(failures.some((failure) => failure.includes("links a missing file: docs/gone.md")));
      assert.ok(failures.some((failure) => failure.includes("does not name the guide docs/agents/orphan.md")));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("names a missing code path, a struck path that is back, and a capture target nobody has", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "whether-agent-docs-"));

    try {
      write(root, "package.json", JSON.stringify({ scripts: { "ui:iterate": "x" } }));
      write(root, "lib/live.ts", "export {};\n");
      write(root, "docs/agents/README.md", "# Guides\n");
      write(
        root,
        "docs/spec.md",
        [
          "Reads `lib/live.ts:4`, `lib/live` and `lib/<name>.ts`, once ~~`lib/deleted.ts`~~.",
          "Also `lib/moved.ts`.",
          "And ~~`lib/live.ts`~~.",
          "`bun run ui:iterate -- --theme light --only home-mobile,nowhere-mobile`",
        ].join("\n"),
      );
      write(root, "docs/archive/old.md", "Built on `lib/moved.ts`.\n");

      const { failures } = checkAgentDocs({ repoRoot: root });

      assert.equal(failures.length, 3, failures.join("\n"));
      assert.match(failures[0] ?? "", /^docs\/spec\.md:2: names a missing file: lib\/moved\.ts/);
      assert.match(failures[1] ?? "", /^docs\/spec\.md:3: strikes through a file that exists/);
      assert.match(failures[2] ?? "", /^docs\/spec\.md:4: names a capture target .*: nowhere-mobile/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("accepts a guide named in backticks in the index", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "whether-agent-docs-"));

    try {
      write(root, "package.json", JSON.stringify({ scripts: {} }));
      write(root, "docs/agents/README.md", "# Guides\n\n- `orphan.md` — a guide\n");
      write(root, "docs/agents/orphan.md", "# Orphan\n");

      assert.deepEqual(checkAgentDocs({ repoRoot: root }).failures, []);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails a long guide with no section index, and passes one that has it", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "whether-agent-docs-"));

    try {
      write(root, "package.json", JSON.stringify({ scripts: {} }));
      write(root, "docs/agents/README.md", "# Guides\n\n- `long.md` — a guide\n");
      write(root, "docs/agents/long.md", `# Long\n\n${"word ".repeat(12_000)}\n`);

      const failures = checkAgentDocs({ repoRoot: root }).failures;
      assert.ok(failures.some((failure) => failure.includes("no section index")));

      write(root, "docs/agents/long.md", `# Long\n\n## Read the section you need\n\n${"word ".repeat(12_000)}\n`);
      assert.deepEqual(checkAgentDocs({ repoRoot: root }).failures, []);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
