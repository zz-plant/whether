import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivateArtifactFields } from "../../../app/share/privateArtifactFields";
import {
  describeVendorTerms,
  EMPTY_PRIVATE_ARTIFACT_INPUT,
  formatPrivateArtifact,
  type PrivateArtifactInput,
  type PrivateArtifactKind,
  type PrivateArtifactWeek,
} from "../../../lib/export/privateArtifacts";
import { EMPTY_OPERATOR_PROFILE, type OperatorProfile } from "../../../lib/operatorProfile";

const now = new Date(2027, 0, 15);

const week: PrivateArtifactWeek = {
  recordDate: "2027-01-11",
  conditions: "Freezing (money is hard to raise)",
  call: "Pause new hiring until funding pressure falls.",
  scores: { fundingPressure: "94", riskAppetite: "45" },
  areas: [
    { label: "Hiring", onHold: true, action: "Only backfills and critical hires.", pauseIf: "Funding pressure > 76 or Risk appetite < 44", restartWhen: "Funding pressure < 66 and Risk appetite > 54" },
    { label: "Spending", onHold: true, action: "Hold new contracts.", pauseIf: "Funding pressure > 76", restartWhen: "Funding pressure < 66" },
    { label: "Roadmap", onHold: false, action: "Ship what pays back in a year.", pauseIf: "Risk appetite < 44", restartWhen: "Risk appetite > 54" },
  ],
  spendingLines: { pause: 76, restart: 66, reading: 94 },
  source: "Source: US Treasury, 2027-01-11, via whether.work",
  permalink: "https://whether.work/briefs/2027-w02",
  recordUrl: "https://whether.work/history/record.csv",
};
const calm: PrivateArtifactWeek = { ...week, areas: week.areas.map((area) => ({ ...area, onHold: false })), spendingLines: { ...week.spendingLines, reading: 40 } };
const company: OperatorProfile = { ...EMPTY_OPERATOR_PROFILE, cashUsd: 3_500_000, monthlyBurnUsd: 300_000, monthlyRevenueUsd: 50_000 };

const write = (kind: PrivateArtifactKind, input: Partial<PrivateArtifactInput> = {}, { from = week, profile = company }: { from?: PrivateArtifactWeek; profile?: OperatorProfile } = {}) =>
  formatPrivateArtifact(kind, { week: from, input: { ...EMPTY_PRIVATE_ARTIFACT_INPUT, ...input }, profile, now });

describe("an artifact written around the reader's own figures", () => {
  it("carries every rule into the board memo word for word", () => {
    const memo = write("board-memo");
    for (const { label, onHold, action, pauseIf, restartWhen } of week.areas) {
      assert.ok(memo.includes(`### ${label}${onHold ? " (on hold)" : ""}\n- Action now: ${action}\n- Pause if: ${pauseIf}\n- Restart when: ${restartWhen}`), label);
    }
    assert.ok(memo.includes(week.call));
    assert.ok(memo.includes(week.source));
  });

  it("works the runway out to the day of the meeting", () => {
    const memo = write("board-memo", { boardDate: "2027-03-17", paused: "- Four engineering roles\n\n• London office", goingAhead: "Billing rewrite" });
    assert.match(memo, /- Runway: 14 months at \$250k net burn a month, from \$3\.5M in cash\. That reaches .*2028\./);
    /* 61 days on: two months gone. */
    assert.match(memo, /- At the board meeting: about 12 months, if net burn doesn't change\./);
    assert.match(memo, /Hiring and spending are on hold this week\.\n\n- Four engineering roles\n- London office\n/);
    assert.match(memo, /## What's going ahead\n- Billing rewrite\n/);
  });

  it("leaves a blank for what it wasn't told, and never fills one in", () => {
    const memo = write("board-memo", {}, { profile: EMPTY_OPERATOR_PROFILE });
    assert.match(memo, /Board meeting: \[date\]\./);
    assert.match(memo, /- \[our runway and net burn\]/);
    assert.match(memo, /- \[what we've paused, and the cash it saves\]/);
    assert.doesNotMatch(memo, /undefined|NaN|null/);
    assert.doesNotMatch(write("board-memo", {}, { from: calm }), /what we've paused, and the cash/);
  });

  it("doesn't count months of runway for a company its revenue covers, or past zero", () => {
    assert.match(write("board-memo", {}, { profile: { ...company, monthlyRevenueUsd: 320_000 } }), /Revenue covers our spending, with \$20k a month left over\./);
    assert.match(write("board-memo", { boardDate: "2028-12-01" }), /Cash runs out before the board meeting/);
    assert.doesNotMatch(write("board-memo", { boardDate: "2026-12-01" }), /At the board meeting/);
  });

  it("gives the team the restart lines and none of the cash", () => {
    const note = write("team-note", { paused: "Four engineering roles", goingAhead: "Billing rewrite" });
    assert.match(note, /Restart when:\n- Hiring: Funding pressure < 66 and Risk appetite > 54\n- Spending: Funding pressure < 66\n/);
    assert.doesNotMatch(note, /\$|runway/i);
    const open = write("team-note", { goingAhead: "Billing rewrite" }, { from: calm });
    assert.match(open, /Nothing is on hold this week\./);
    assert.match(open, /Pause if:\n- Hiring: Funding pressure > 76 or Risk appetite < 44/);
    assert.doesNotMatch(open, /Paused:/);
  });

  it("ties the vendor terms to the spending lines and a record both sides can read", () => {
    const terms = write("vendor-terms", { vendor: " Acme Cloud ", vendorMonthlyUsd: 20_000, vendorTermEnds: "2028-01-15" });
    assert.match(terms, /^Terms to ask Acme Cloud for\nDraft for a lawyer to review\. This is not legal advice\./);
    assert.match(terms, /if Funding Pressure is above 76 at the end of any month/);
    assert.match(terms, /once Funding Pressure is below 66/);
    assert.ok(terms.includes(week.recordUrl));
    /* What the reader pays is theirs to know, not the vendor's to read back. */
    assert.doesNotMatch(terms, /\$|20,?000/);
  });

  it("says what the terms are worth, and that a crossed line is already usable", () => {
    const input = { ...EMPTY_PRIVATE_ARTIFACT_INPUT, vendorMonthlyUsd: 20_000, vendorTermEnds: "2028-01-15" };
    assert.deepEqual(describeVendorTerms(week, input, now), [
      "You owe about $240k over the 12 months left on this contract. With these terms, you could end it once the line is crossed and owe one month's notice, $20k.",
      "Funding pressure is 94, already past 76, so you could use section 2 from the first month-end. Expect the vendor to notice.",
    ]);
    assert.deepEqual(describeVendorTerms(calm, EMPTY_PRIVATE_ARTIFACT_INPUT, now), []);
  });

  it("asks only for what the text uses", () => {
    const labels = (artifact: PrivateArtifactKind) => {
      const html = renderToStaticMarkup(<PrivateArtifactFields artifact={artifact} input={EMPTY_PRIVATE_ARTIFACT_INPUT} onInput={() => {}} profile={EMPTY_OPERATOR_PROFILE} onProfile={() => {}} />);
      return [...html.matchAll(/<label[^>]*>([^<]*)/g)].map(([, label]) => label);
    };
    assert.deepEqual(labels("team-note"), ["What you&#x27;ve paused, one per line", "What&#x27;s going ahead, one per line"]);
    assert.deepEqual(labels("vendor-terms"), ["Vendor", "What it costs a month ($)", "When the current term ends"]);
    assert.equal(labels("board-memo").length, 6);
  });
});
