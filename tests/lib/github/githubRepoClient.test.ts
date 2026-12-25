import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { GitHubRepoClient } from "../../../lib/github/repoClient";

describe("GitHubRepoClient fetch binding", () => {
  it("calls the injected fetch as a function, not as a method of the client", async () => {
    const fetcher: typeof fetch = async function (this: unknown, _input, _init) {
      if (this !== undefined) throw new Error("fetch called with a receiver");
      return new Response(JSON.stringify({ object: { sha: "abc123" } }), { status: 200 });
    };
    const client = new GitHubRepoClient({ token: "test-token", repository: "zz-plant/whether", fetcher });
    assert.equal(await client.getBranchHeadSha("main"), "abc123");
  });
});
