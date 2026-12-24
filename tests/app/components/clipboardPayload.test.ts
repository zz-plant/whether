import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { isClipboardAvailable, writeClipboard } from "../../../app/components/useClipboardCopy";
import { canShareImageFiles, canShareNatively, shareNatively } from "../../../app/components/nativeShare";

/**
 * The one clipboard write (`writeClipboard`) and the one share sheet
 * (`shareNatively`), against a mocked `navigator`. Every copy control in the app
 * goes through these (`tests/repoRules/clipboardFailureReporting.test.tsx` holds that), so
 * "Copied" means a write resolved and a dismissed share sheet is never a failure.
 */

class FakeClipboardItem {
  constructor(readonly data: Record<string, unknown>) {}
}

type Calls = { write: FakeClipboardItem[][]; writeText: string[] };

/** The first item of the first `write`, failing the test where there was none. */
const blobText = async (value: unknown) => {
  const blob = await value;
  assert.ok(blob instanceof Blob, "expected a Blob");
  return blob.text();
};

const firstItem = (calls: Calls): FakeClipboardItem => {
  const item = calls.write.at(0)?.at(0);
  assert.ok(item, "expected a ClipboardItem write");
  return item;
};

const nav: object = globalThis.navigator;
const original = {
  clipboard: Object.getOwnPropertyDescriptor(nav, "clipboard"),
  share: Object.getOwnPropertyDescriptor(nav, "share"),
  canShare: Object.getOwnPropertyDescriptor(nav, "canShare"),
  ClipboardItem: Object.getOwnPropertyDescriptor(globalThis, "ClipboardItem"),
};

const setNavigator = (key: "clipboard" | "share" | "canShare", value: unknown) => {
  Object.defineProperty(nav, key, { value, configurable: true, writable: true });
};

const restore = (target: object, key: string, descriptor: PropertyDescriptor | undefined) => {
  if (descriptor) Object.defineProperty(target, key, descriptor);
  else Reflect.deleteProperty(target, key);
};

const mockClipboard = (options: { write?: "ok" | "reject" | "missing"; writeText?: "ok" | "reject" | "missing"; item?: boolean } = {}) => {
  const { write = "ok", writeText = "ok", item = true } = options;
  const calls: Calls = { write: [], writeText: [] };
  const clipboard: Record<string, unknown> = {};
  if (write !== "missing") {
    clipboard.write = async (items: FakeClipboardItem[]) => {
      calls.write.push(items);
      // A real write settles every promised value before it resolves.
      for (const entry of items) await Promise.all(Object.values(entry.data));
      if (write === "reject") throw new DOMException("Refused", "NotAllowedError");
    };
  }
  if (writeText !== "missing") {
    clipboard.writeText = async (text: string) => {
      calls.writeText.push(text);
      if (writeText === "reject") throw new DOMException("Refused", "NotAllowedError");
    };
  }
  setNavigator("clipboard", clipboard);
  if (item) Object.defineProperty(globalThis, "ClipboardItem", { value: FakeClipboardItem, configurable: true, writable: true });
  else Reflect.deleteProperty(globalThis, "ClipboardItem");
  return calls;
};

beforeEach(() => {
  setNavigator("clipboard", undefined);
  setNavigator("share", undefined);
  setNavigator("canShare", undefined);
});

afterEach(() => {
  restore(nav, "clipboard", original.clipboard);
  restore(nav, "share", original.share);
  restore(nav, "canShare", original.canShare);
  restore(globalThis, "ClipboardItem", original.ClipboardItem);
});

describe("writeClipboard: plain text", () => {
  it("writes the text and resolves ok", async () => {
    const calls = mockClipboard();
    assert.deepEqual(await writeClipboard("brief"), { ok: true });
    assert.deepEqual(calls.writeText, ["brief"]);
    assert.equal(calls.write.length, 0);
  });

  it("says unavailable when there is no clipboard", async () => {
    assert.equal(isClipboardAvailable(), false);
    assert.deepEqual(await writeClipboard("brief"), { ok: false, reason: "unavailable" });
  });

  it("says write-failed when the write is refused", async () => {
    mockClipboard({ writeText: "reject" });
    assert.deepEqual(await writeClipboard("brief"), { ok: false, reason: "write-failed" });
  });
});

describe("writeClipboard: text with HTML", () => {
  it("writes one ClipboardItem carrying both types", async () => {
    const calls = mockClipboard();
    assert.deepEqual(await writeClipboard({ text: "# Slide", html: "<h1>Slide</h1>" }), { ok: true });
    assert.equal(calls.write.length, 1);
    const item = firstItem(calls);
    assert.deepEqual(Object.keys(item.data).sort(), ["text/html", "text/plain"]);
    assert.equal(await blobText(item.data["text/html"]), "<h1>Slide</h1>");
    assert.equal(await blobText(item.data["text/plain"]), "# Slide");
    assert.deepEqual(calls.writeText, [], "no plain-text write after a rich one resolved");
  });

  it("falls back to the plain text when the rich write is refused", async () => {
    const calls = mockClipboard({ write: "reject" });
    assert.deepEqual(await writeClipboard({ text: "# Slide", html: "<h1>Slide</h1>" }), { ok: true });
    assert.deepEqual(calls.writeText, ["# Slide"]);
  });

  it("falls back to the plain text where ClipboardItem is missing", async () => {
    const calls = mockClipboard({ item: false });
    assert.deepEqual(await writeClipboard({ text: "# Slide", html: "<h1>Slide</h1>" }), { ok: true });
    assert.equal(calls.write.length, 0);
    assert.deepEqual(calls.writeText, ["# Slide"]);
  });

  it("fails only when both writes are refused", async () => {
    mockClipboard({ write: "reject", writeText: "reject" });
    assert.deepEqual(await writeClipboard({ text: "# Slide", html: "<h1>Slide</h1>" }), {
      ok: false,
      reason: "write-failed",
    });
  });

  it("is available with only the rich write", async () => {
    mockClipboard({ writeText: "missing" });
    assert.equal(isClipboardAvailable({ text: "a", html: "<p>a</p>" }), true);
    assert.equal(isClipboardAvailable("a"), false);
  });
});

describe("writeClipboard: ClipboardItem data", () => {
  it("passes a promised image through without awaiting it first", async () => {
    const calls = mockClipboard();
    let settle: (blob: Blob) => void = () => {};
    const render = new Promise<Blob>((resolve) => {
      settle = resolve;
    });
    const pending = writeClipboard({ items: { "image/png": render } });
    await Promise.resolve();
    assert.equal(calls.write.length, 1, "the write starts before the image has rendered");
    assert.equal(firstItem(calls).data["image/png"], render);
    settle(new Blob(["png"], { type: "image/png" }));
    assert.deepEqual(await pending, { ok: true });
  });

  it("fails when the item write is refused and there is no fallback text", async () => {
    const calls = mockClipboard({ write: "reject" });
    assert.deepEqual(await writeClipboard({ items: { "image/png": new Blob(["png"]) } }), {
      ok: false,
      reason: "write-failed",
    });
    assert.deepEqual(calls.writeText, []);
  });

  it("fails when the promised image itself fails to render", async () => {
    mockClipboard();
    const render = Promise.reject(new Error("HTTP 500"));
    assert.deepEqual(await writeClipboard({ items: { "image/png": render } }), { ok: false, reason: "write-failed" });
  });

  it("uses fallbackText when the item write is refused", async () => {
    const calls = mockClipboard({ write: "reject" });
    assert.deepEqual(await writeClipboard({ items: { "image/png": new Blob(["png"]) }, fallbackText: "link" }), {
      ok: true,
    });
    assert.deepEqual(calls.writeText, ["link"]);
  });

  it("says unavailable without ClipboardItem or fallback text", async () => {
    mockClipboard({ item: false });
    assert.deepEqual(await writeClipboard({ items: { "image/png": new Blob(["png"]) } }), {
      ok: false,
      reason: "unavailable",
    });
  });
});

describe("shareNatively", () => {
  const data = { title: "Brief", text: "The call", url: "https://whether.work" };

  it("is unsupported without share or canShare", async () => {
    assert.equal(canShareNatively(data), false);
    assert.equal(await shareNatively(data), "unsupported");
    setNavigator("share", async () => {});
    assert.equal(canShareNatively(data), false, "a browser that cannot say whether it can share is treated as unable");
  });

  it("is unsupported when canShare says no or throws", async () => {
    let shared = 0;
    setNavigator("share", async () => {
      shared += 1;
    });
    setNavigator("canShare", () => false);
    assert.equal(await shareNatively(data), "unsupported");
    setNavigator("canShare", () => {
      throw new TypeError("bad data");
    });
    assert.equal(await shareNatively(data), "unsupported");
    assert.equal(shared, 0);
  });

  it("calls share inside the same tick and reports shared", async () => {
    const seen: ShareData[] = [];
    setNavigator("canShare", () => true);
    setNavigator("share", async (payload: ShareData) => {
      seen.push(payload);
    });
    const pending = shareNatively(data);
    assert.equal(seen.length, 1, "navigator.share runs before the first await, inside the tap");
    assert.equal(await pending, "shared");
  });

  it("treats a dismissed sheet as a quiet cancel and any other refusal as a failure", async () => {
    setNavigator("canShare", () => true);
    setNavigator("share", async () => {
      throw new DOMException("Share canceled", "AbortError");
    });
    assert.equal(await shareNatively(data), "cancelled");
    setNavigator("share", async () => {
      throw new DOMException("No user gesture", "NotAllowedError");
    });
    assert.equal(await shareNatively(data), "failed");
  });

  it("probes for image files with a PNG", () => {
    const probes: ShareData[] = [];
    setNavigator("share", async () => {});
    setNavigator("canShare", (payload: ShareData) => {
      probes.push(payload);
      return true;
    });
    assert.equal(canShareImageFiles(), true);
    assert.equal(probes.at(0)?.files?.at(0)?.type, "image/png");
  });
});
