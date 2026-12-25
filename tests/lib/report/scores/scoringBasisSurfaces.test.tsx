import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { DecisionHero } from "../../../../app/components/DecisionHero";
import { TrustStrip } from "../../../../app/components/trustStrip";
import { signalsClusterStaticParams } from "../../../../app/signals/clusterRoutes";
import { FormulaReference } from "../../../../app/trust/formulaReference";
import { buildAgentInterfaceFromContext, loadAgentInterfaceContext } from "../../../../lib/agentInterface";
import { agentStateSchema, buildAgentState } from "../../../../lib/agentState";
import { buildSlackBrief } from "../../../../lib/export/briefBuilders";
import { buildInvestorUpdateSnippetParts, formatInvestorUpdateSnippet } from "../../../../lib/export/investorUpdateSnippet";
import { buildWeeklyOperatorBriefPayload, buildWeeklyOperatorBriefPlainText } from "../../../../lib/export/weeklyOperatorBrief";
import { macroSeries } from "../../../../lib/macroSnapshot";
import { buildOperatingSnapshot } from "../../../../lib/operatingState/snapshot";
import { DEFAULT_THRESHOLDS, ENGINE_VERSION, evaluateRegime } from "../../../../lib/regimeEngine";
import { BRIEF_FORMATS, briefArtifactToSlidePayload, formatBriefArtifact } from "../../../../lib/report/brief/briefArtifact";
import { briefArtifactOf, briefSourceFromSnapshot, buildBriefDocument } from "../../../../lib/report/brief/briefDocument";
import { buildTrustStripProps } from "../../../../lib/report/signals/evidenceReaderModel";
import { buildPublishedBriefEmailUpdate, buildPublishedBriefSlackUpdate, describeCitableBriefBasis, findPublishedBrief, getPublishedBriefs } from "../../../../lib/report/brief/publishedBriefs";
import { resolveScoringBasis } from "../../../../lib/report/scores/scoringBasis";
import { formatMeetingSlideMarkdown } from "../../../../lib/export/meetingSlideExport";
import { snapshotData } from "../../../../lib/snapshot";
import { textsOf } from "../../../fixtures/htmlQuery";
import { homeElements, readingAt, renderHome, type HomeReading, type HomeRenderOptions } from "../../../fixtures/renderHome";
import { mountRouter, propsHandedTo, renderToHtml } from "../../../fixtures/renderPage";
import { buildReportDataFixture, liveMacroSeries } from "../../../fixtures/reportFixtures";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

/*
 * Every call states its basis (2026-10-09): the status strip, the published
 * brief, /trust, every paste and the email, and `scoringBasis` in the API and
 * MCP answers. The bundled reading is the one these read: its curated
 * startup-market inputs take risk appetite from 52 to 41, across its change
 * line, so it carries a warning too.
 */
const RECORD = "Scored on the same data we used for past months.";
const WARNING = "Startup-market inputs would put risk appetite at 41, below 50.";

const liveSnapshot = () =>
  buildOperatingSnapshot({
    treasury: { ...snapshotData, isLive: true, fallback_at: undefined, fallback_reason: undefined, record_date: "2026-08-28", fetched_at: "2026-08-28T12:00:00.000Z" },
    macroSeries: liveMacroSeries,
    now: new Date("2026-08-31T12:00:00.000Z"),
  });

describe("the basis on every surface", () => {
  it("is in the status strip, with the warning, on every route that builds one", async () => {
    const assessment = evaluateRegime(snapshotData, DEFAULT_THRESHOLDS, macroSeries);
    const reportData = buildReportDataFixture({ assessment });
    assert.equal(reportData.scoringBasis.warning, WARNING);
    const html = renderToStaticMarkup(
      <TrustStrip
        {...buildTrustStripProps({
          recordDateLabel: reportData.recordDateLabel,
          isFallback: false,
          confidenceLabel: "MED",
          assessment,
          scoringBasis: reportData.scoringBasis,
        })}
      />,
    );
    assert.match(html, /<dt[^>]*>Based on<\/dt><dd[^>]*>The same data we used for past months<span[^>]*data-basis-warning/);

    /* A phone's one-line strip prints the warning's four-word form, with the full
       sentence from sm (2026-10-27): it ran four lines of every phone intro. */
    assert.equal(reportData.scoringBasis.warningShort, "startup-market inputs left out");
    const line = renderToStaticMarkup(
      <TrustStrip
        {...buildTrustStripProps({
          recordDateLabel: reportData.recordDateLabel,
          isFallback: false,
          confidenceLabel: "MED",
          assessment,
          scoringBasis: reportData.scoringBasis,
        })}
        phoneLayout="line"
        href="/signals#source-board"
      />,
    );
    /* A strip that links to /trust leads with what counting them would change
       (2026-11-03); the arithmetic and the reason stay on unlinked strips and /trust. */
    assert.equal(reportData.scoringBasis.consequence, "With them counted, conditions would be Stormy.");
    assert.match(line, /<dt[^>]*>Based on<\/dt>\s*<dd[^>]*>Startup-market inputs left out<span[^>]*data-basis-warning[^>]*>\u00A0·\u00A0Counting them, conditions would be Stormy\.<\/span>/);
    assert.doesNotMatch(line, /would put risk appetite at 41/);
    assert.match(html, /Startup-market inputs would put risk appetite at 41, below 50\./);
    assert.equal(reportData.scoringBasis.countedReading?.regime, "VOLATILE");

    /* Where the card says "Feels like", the strip still names the inputs and stops there. */
    const props = buildTrustStripProps({
      recordDateLabel: "Oct 6, 2026",
      isFallback: false,
      isHistorical: false,
      degradedSourceCount: 0,
      confidenceLabel: "MED",
      assessment,
      scoringBasis: reportData.scoringBasis,
    });
    const onCard = renderToStaticMarkup(
      <TrustStrip {...props} basis={{ ...props.basis, consequenceOnCard: true }} phoneLayout="line" href="/signals#source-board" />,
    );
    assert.match(onCard, /Startup-market inputs left out/);
    assert.doesNotMatch(onCard, /(With them counted|Counting them), conditions would be/);

    const strip = async (page: ReactNode) => textsOf(await renderToHtml(page), "[data-trust-strip]").join(" ");
    const { default: SignalsPage } = await import("../../../../app/signals/page");
    const { default: ClusterPage } = await import("../../../../app/signals/[cluster]/page");
    const { default: OperatePage } = await import("../../../../app/operate/page");
    const { DecisionAnswerPageContent } = await import("../../../../app/answers/decisionAnswerPageContent");
    const slug = "should-startups-raise-capital-now";
    const strips = {
      "/signals": await strip(await SignalsPage({})),
      "/signals/[cluster]": await strip(await ClusterPage({ params: Promise.resolve({ cluster: signalsClusterStaticParams[0]?.cluster ?? "" }) })),
      "/operate": await strip(await OperatePage({})),
      "/answers": await strip(await DecisionAnswerPageContent({ slug, route: `/answers/${slug}` })),
    };
    for (const [route, text] of Object.entries(strips)) assert.match(text, /Based on.*startup-market inputs/i, `${route} hands the strip its basis`);
    /* The homepage's card says it in the line under the call, and its strip leaves it there. */
    assert.match(textsOf(await renderHome(), "[data-hero-confidence]").join(" "), /Startup-market inputs aren't counted\./);
  });

  /* The homepage alone says why the live conditions differ from the published week's. */
  it("says on the homepage why a live reading differs from the published week, and on no archived month", async () => {
    /* A week published on more data than the record has: read again today, it is Cloudy. */
    const live = "DEFENSIVE";
    const noteOn = (recordDate: string) => describeCitableBriefBasis({ currentRecordDate: recordDate, live: { regime: live }, thresholds: DEFAULT_THRESHOLDS });
    const brief = getPublishedBriefs().find((published) => noteOn(published.recordDate));
    assert.ok(brief);
    const cloudy = readingAt({ tightness: 90, riskAppetite: 55 }, { tightness: 0, riskAppetite: 1 }, live);
    const reading = (data: HomeReading): HomeReading => {
      const week = cloudy(data);
      return { ...week, treasury: { ...week.treasury, record_date: brief.recordDate } };
    };
    const noteFor = async (options: HomeRenderOptions) => propsHandedTo(await homeElements(options), DecisionHero)[0]?.published;
    assert.deepEqual(await noteFor({ reading }), { text: noteOn(brief.recordDate), href: `/brief/${brief.slug}` }, "the reason, and a link to what was published");
    assert.ok(textsOf(await renderHome({ reading }), "#share-ready-artifact").join(" ").includes(noteOn(brief.recordDate) ?? "no note"), "on the card");
    assert.equal(await noteFor({ reading, searchParams: { month: "3", year: "2023" } }), undefined);
  });

  it("is on a published brief, from the engine its record names, without editing the record", async () => {
    const page = await import("../../../../app/brief/[week]/page");
    const html = renderToStaticMarkup(await page.default({ params: Promise.resolve({ week: "2026-w41" }) }));
    const card = html.slice(html.indexOf('id="share-ready-artifact"'), html.indexOf("What changed this week"));
    assert.match(card, /Scored on more data than we had for past months/, "a week frozen before the record basis says it counted more");

    const w41 = findPublishedBrief("2026-w41");
    assert.ok(w41);
    assert.match(buildPublishedBriefSlackUpdate(w41), /· scored on more data than we had for past months$/m);
    assert.match(buildPublishedBriefEmailUpdate(w41), /^• Scored on more data than we had for past months\.$/m);
  });

  it("is on /trust, with what this week's inputs outside the record would make the scores", () => {
    const assessment = evaluateRegime(snapshotData, DEFAULT_THRESHOLDS, macroSeries);
    const html = renderToStaticMarkup(
      <FormulaReference scoringBasis={resolveScoringBasis({ engineVersion: ENGINE_VERSION, assessment })} />,
    );
    assert.match(html, /id="record-basis"/);
    assert.match(html, /Count only what we can test against past months\./);
    assert.match(html, /Interest rates, the yield curve, the pace of rate rises, stock-market volatility \(the VIX\) and the Chicago Fed financial conditions index count toward the scores\./);
    assert.match(html, /The high-yield credit spread has public history only from October 2023\. The venture funding pace and the tech-layoff trend are updated by hand and have no history to test\. We show them, but they don(?:&#x27;|')t count\./);
    assert.match(html, /Counting them this week would put risk appetite at 41, where we published 52\./);
  });

  it("is in every paste and in the email", async () => {
    const snapshot = liveSnapshot();
    const document = buildBriefDocument(briefSourceFromSnapshot(snapshot), snapshot.weeklyCall);
    assert.equal(document.provenance.scoringBasis.sentence, RECORD);

    const island = briefArtifactOf(document);
    for (const format of BRIEF_FORMATS) {
      assert.match(formatBriefArtifact(island, format.id, "https://origin.test"), /scored on the same data we used for past months/, `the ${format.label} paste`);
    }
    assert.match(formatMeetingSlideMarkdown(briefArtifactToSlidePayload(island)), /scored on the same data we used for past months/, "the slide");

    const slack = buildSlackBrief(document);
    assert.match(slack, /Room before a change: [^\n]* · Scored on the same data we used for past months$/m, "the Monday post's stamp");
    assert.match(slack, new RegExp(`^• ${WARNING.replace(/[.()]/g, "\\$&")} They're left out because their data doesn't go back far enough to check against past months\\.$`, "m"), "and why it could be wrong");
    assert.match(slack, /^Not counted: startup-market inputs, which would take risk appetite down 11 points\.$/m, "under what moved the scores");

    assert.match(buildWeeklyOperatorBriefPlainText(buildWeeklyOperatorBriefPayload(document)), /^Scored on the same data we used for past months\.$/m, "the operator brief");
    assert.match(formatInvestorUpdateSnippet(buildInvestorUpdateSnippetParts(document, []), null), /scored on the same data we used for past months\./, "the investor update");

    const { sendWeeklyBrief } = await import("../../../../lib/email/sendWeeklyBrief");
    const { getSubscriberStore, resetSubscriberStore } = await import("../../../../lib/email/subscriberStore");
    resetSubscriberStore();
    const store = getSubscriberStore();
    const subscriber = await store.subscribe("operator@example.com");
    await store.verifyEmail(subscriber.confirmToken ?? "");
    const mailed: Array<{ text: string; html: string }> = [];
    Reflect.set(globalThis, "EMAIL", { send: async (message: { text: string; html: string }) => void mailed.push(message) });
    try {
      const sent = await sendWeeklyBrief({ snapshot, weeklyCall: snapshot.weeklyCall, now: new Date("2026-08-31T12:00:00.000Z") });
      assert.equal(sent.sent, 1, sent.error);
    } finally {
      Reflect.deleteProperty(globalThis, "EMAIL");
      resetSubscriberStore();
    }
    assert.match(mailed[0]?.text ?? "", new RegExp(`^${RECORD} ${WARNING}$`.replace(/[()]/g, "\\$&"), "m"), "the email's text");
    assert.match(mailed[0]?.html ?? "", /Scored on the same data we used for past months\./, "and its HTML");
  });

  it("is an additive field in the API and MCP answers, beside every field they had", async () => {
    const context = await loadAgentInterfaceContext("test");
    const state = buildAgentState(context);
    assert.deepEqual(agentStateSchema.parse(state), state, "the published schema describes it");
    assert.equal(state.scoringBasis.key, "record");
    assert.equal(state.scoringBasis.label, "Scored on the same data we used for past months");
    assert.equal(state.scoringBasis.warning, context.reportData.scoringBasis.warning);
    assert.deepEqual(state.scores.riskAppetite.moved.map((part) => part.source).includes("startupMarket"), false, "no part of a move is an input left out");

    const brief = buildAgentInterfaceFromContext("weekly", context);
    assert.deepEqual(brief.scoringBasis, state.scoringBasis, "the full brief carries the same field");

    const { GET } = await import("../../../../app/api/scores/route");
    const scores: { scoringBasis?: unknown } = await (await GET()).json();
    assert.deepEqual(scores.scoringBasis, state.scoringBasis, "/api/scores");
  });
});
