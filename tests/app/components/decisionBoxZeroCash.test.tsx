import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { OperatorProfileNumberField } from "../../../app/components/operatorProfileFields";

const box = (props: { field: "cashUsd" | "monthlyBurnUsd"; allowZero?: boolean }) =>
  OperatorProfileNumberField({ label: "Cash", placeholder: "$2.1M", value: undefined, onCommit: () => {}, ...props }).props;

describe("the decision box's cash", () => {
  it("takes $0 as an answer, and reads every other amount as before", () => {
    const cash = box({ field: "cashUsd", allowZero: true });
    for (const typed of ["0", "$0", "0.00"]) {
      assert.equal(cash.parse(typed), 0, typed);
      assert.equal(cash.allows(0), true);
    }
    const plain = box({ field: "cashUsd" });
    for (const typed of ["$1.2M", "1200000", "0.5M", "-5", "lots", ""]) assert.equal(cash.parse(typed), plain.parse(typed), typed);
  });

  it("is the only box that does: the planner has nothing to plan with no cash", async () => {
    assert.equal(box({ field: "cashUsd" }).parse("0"), null);
    assert.match(await readFile("app/components/home/AskDecisionFollowUps.tsx", "utf8"), /field="cashUsd"\s+allowZero/);
  });
});
