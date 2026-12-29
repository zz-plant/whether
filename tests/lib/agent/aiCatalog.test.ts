import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "bun:test";
import { GET as getAuthMd } from "../../../app/auth.md/route";
import { agentCatalogResponse } from "../../../lib/agent/aiCatalog";
import { AGENT_SKILLS_INDEX_PATH, AI_CATALOG_PATH, MCP_SERVER_CARD_PATH } from "../../../lib/agent/discovery";
import { MCP_PROTOCOL_VERSIONS } from "../../../lib/mcp/serverIdentity";

/*
 * What an agent reads before it connects. Each document repeats something another file owns (the
 * registry entry, the plugin's skill), and is read by clients that never report a mistake, so the
 * copies are held to their sources here.
 */

const origin = "https://whether.work";
const respond = (path: string, method = "GET") => {
  const response = agentCatalogResponse(new Request(`${origin}${path}`, { method }));
  assert.ok(response, `${path} is answered`);
  return response;
};

describe("the AI Catalog, the MCP server card and the skills index", () => {
  it("answers each path in its own media type, to any origin, and leaves the rest to the app", async () => {
    for (const [path, type] of [
      [AI_CATALOG_PATH, "application/ai-catalog+json"],
      [MCP_SERVER_CARD_PATH, "application/mcp-server-card+json"],
      [AGENT_SKILLS_INDEX_PATH, "application/json"],
    ] as const) {
      const response = respond(path);
      assert.equal(response.status, 200);
      assert.ok(response.headers.get("content-type")?.startsWith(type), path);
      assert.equal(response.headers.get("access-control-allow-origin"), "*");
      const head = respond(path, "HEAD");
      assert.equal(head.status, 200);
      assert.equal(await head.text(), "");
      assert.equal(respond(path, "POST").status, 405);
    }
    for (const path of ["/", "/api/mcp", "/.well-known/agent-card.json", "/constructor"]) {
      assert.equal(agentCatalogResponse(new Request(`${origin}${path}`)), null, path);
    }
  });

  it("lists the server card and the OpenAPI document, each once and by address", async () => {
    const catalog = await respond(AI_CATALOG_PATH).json();
    assert.equal(catalog.specVersion, "1.0");
    assert.deepEqual(
      catalog.entries.map((entry: { type: string; url: string }) => [entry.type, entry.url]),
      [
        ["application/mcp-server-card+json", `${origin}${MCP_SERVER_CARD_PATH}`],
        ["application/vnd.oai.openapi+json;version=3.1", `${origin}/openapi.json`],
      ],
    );
    for (const entry of catalog.entries) {
      assert.match(entry.identifier, /^urn:air:whether\.work:[a-z-]+:[a-z-]+$/);
      assert.ok(entry.representativeQueries.length >= 2 && entry.representativeQueries.length <= 5);
    }
  });

  it("describes the server as the registry entry does", async () => {
    const card = await respond(MCP_SERVER_CARD_PATH).json();
    const registryEntry = JSON.parse(readFileSync("server.json", "utf8"));
    for (const field of ["name", "title", "description", "version", "websiteUrl"]) {
      assert.equal(card[field], registryEntry[field], field);
    }
    assert.ok(card.description.length <= 100);
    assert.deepEqual(card.remotes, [{ ...registryEntry.remotes[0], supportedProtocolVersions: [...MCP_PROTOCOL_VERSIONS] }]);
    assert.equal(card.tools, undefined, "tools are read from tools/list");
  });

  it("links a copy of each of the plugin's skills that matches its digest", async () => {
    const { skills } = await respond(AGENT_SKILLS_INDEX_PATH).json();
    assert.deepEqual(skills.map(({ name }: { name: string }) => name).sort(), readdirSync("plugins/whether/skills").sort());
    for (const skill of skills) {
      const served = readFileSync(`public${new URL(skill.url).pathname}`);
      const source = readFileSync(`plugins/whether/skills/${skill.name}/SKILL.md`);
      assert.ok(served.equals(source), `${skill.name}: copy plugins/whether/skills/ to public/skills/ after an edit`);
      assert.equal(skill.digest, `sha256:${createHash("sha256").update(served).digest("hex")}`, skill.name);
    }
  });

  it("is routed by the Worker, since app/.well-known is never registered", () => {
    assert.match(readFileSync("worker/index.ts", "utf8"), /agentCatalogResponse\(request\);\s*if \(agentCatalog\) return agentCatalog;/);
  });
});

describe("/auth.md", () => {
  it("names itself in the heading and says there is nothing to register for", async () => {
    const body = await (await getAuthMd()).text();
    assert.match(body.split("\n")[0] ?? "", /^# .*auth\.md/);
    assert.match(body, /Registration: none\./);
  });
});
