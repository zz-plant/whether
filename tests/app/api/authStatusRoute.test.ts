import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";
import { GET } from "../../../app/api/auth/status/route";

const status = (token?: string) =>
  GET(new Request("http://localhost/api/auth/status", token ? { headers: { authorization: `Bearer ${token}` } } : {}));

describe("/api/auth/status", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "WHETHER_API_KEY");
    Reflect.deleteProperty(globalThis, "WHETHER_TOKEN");
  });

  /* The route read `process.env` alone, so a key set as a Worker binding refused every token. */
  it("accepts the key when it is set as a Worker binding", async () => {
    Object.assign(globalThis, { WHETHER_API_KEY: "binding-key" });

    assert.equal((await status("binding-key")).status, 200);
    assert.equal((await status("other")).status, 401);
  });

  it("falls back to WHETHER_TOKEN, and refuses a missing token", async () => {
    Object.assign(globalThis, { WHETHER_TOKEN: "fallback-key" });

    assert.equal((await status("fallback-key")).status, 200);
    const missing = await status();
    assert.equal(missing.status, 401);
    const body: { error: string } = await missing.json();
    assert.equal(body.error, "missing_token");
  });
});
