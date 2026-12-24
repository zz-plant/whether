import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RunwayConditionedNotes } from "../../../../app/components/RunwayConditionedNotes";
import { DecisionHero } from "../../../../app/components/DecisionHero";
import { CompanyCalibration } from "../../../../app/components/home/CompanyCalibration";
import { homeElements } from "../../../fixtures/renderHome";
import { mountRouter, propsHandedTo } from "../../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

/*
 * Server-rendered, so no band and no figure: what every reader sees before
 * hydration and what a reader who has not chosen sees after it.
 */
describe("runway notes on the homepage", () => {
  it("print nothing until a runway is chosen, under the one control that chooses it", async () => {
    /* They carried a four-band picker of their own, then a line sending the reader to the
       control; they sit under it now (`CompanyCalibration`), which says what the default is. */
    assert.equal(renderToStaticMarkup(<RunwayConditionedNotes regime="DEFENSIVE" />), "");
    const page = await homeElements();
    assert.equal(propsHandedTo(page, RunwayConditionedNotes).length, 1, "the page mounts them once");
    const [calibration] = propsHandedTo(page, CompanyCalibration);
    assert.deepEqual(propsHandedTo(calibration?.runwayNotes, RunwayConditionedNotes), [{ regime: propsHandedTo(page, DecisionHero)[0]?.regime }], "under the runway control, for the week's own conditions");
  });
});
