import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { clearSavedData } from "../../../app/components/localDataControls";
import { buildOperatorRunwayCookie } from "../../../lib/report/company/operatorRunway";
import { buildOperatorStageCookie } from "../../../lib/report/company/operatorStage";
import { buildHomeDecisionCookie } from "../../../lib/report/home/homeSectionModel";
import { STORAGE_KEYS } from "../../../lib/storage/keys";

const store = (keys: readonly string[]) => {
  const held = new Map(keys.map((key) => [key, "1"]));
  return {
    get length() { return held.size; },
    key: (index: number) => [...held.keys()][index] ?? null,
    removeItem: (key: string) => void held.delete(key),
    keys: () => [...held.keys()],
  };
};

/** A cookie jar that keeps names, and drops one set with no time left, as a browser does. */
const jar = (setters: readonly string[]) => {
  const names = new Map<string, string>();
  const page = {
    get cookie() { return [...names].map(([name, value]) => `${name}=${value}`).join("; "); },
    set cookie(line: string) {
      const [pair = "", ...attributes] = line.split("; ");
      const [name = "", value = ""] = pair.split("=");
      if (attributes.includes("max-age=0") && attributes.includes("path=/")) names.delete(name);
      else names.set(name, value);
    },
  };
  for (const line of setters) page.cookie = line;
  return page;
};

describe("Clear saved data", () => {
  it("clears the stage, runway and decision cookies, and leaves any other", () => {
    const document = jar([buildOperatorStageCookie("seed"), buildOperatorRunwayCookie("balanced"), buildHomeDecisionCookie("hiring"), "other=1; path=/"]);
    assert.match(document.cookie, /stage=seed.*runway=.*decision=hiring/);
    clearSavedData({ localStorage: store([]), sessionStorage: store([]), document });
    assert.equal(document.cookie, "other=1");
  });

  it("clears every saved key, listed or not, but the choice to turn measurement off and the tab's landing marks", () => {
    const localStorage = store([...Object.values(STORAGE_KEYS), "whether.lastReadSnapshot", "whether.activation.lastWeek"]);
    const sessionStorage = store([STORAGE_KEYS.landing, "whether.content-measurement.landed", "whether.search.recorded:lease:"]);
    clearSavedData({ localStorage, sessionStorage, document: jar([]) });
    assert.deepEqual(localStorage.keys(), [STORAGE_KEYS.measurementOff, STORAGE_KEYS.landing]);
    assert.deepEqual(sessionStorage.keys(), [STORAGE_KEYS.landing, "whether.content-measurement.landed"]);
  });

  it("still clears the cookies where storage is blocked", () => {
    const document = jar([buildOperatorStageCookie("seed")]);
    const blocked = { get length(): number { throw new Error("blocked"); }, key: () => null, removeItem: () => {} };
    clearSavedData({ localStorage: blocked, sessionStorage: blocked, document });
    assert.equal(document.cookie, "");
  });
});
