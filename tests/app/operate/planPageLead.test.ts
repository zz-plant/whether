import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { createElement, Fragment, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { Toast } from "@base-ui/react/toast";
import { AskDecision } from "../../../app/components/home/AskDecision";
import { OperationsExecutionStepper } from "../../../app/operate/components/planningExecutionStepper";
import { AreaTable } from "../../../app/components/ui/areaTable";
import { buildPlanningPageModel } from "../../../app/operate/planningPageModel";
import { operationsSectionLinks } from "../../../lib/navigation/planningNavigation";
import { insightDatabase } from "../../../data/recommendations";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";
import { assertQuestionsVisible } from "../../fixtures/questionMarkup";

serveUnreachableUpstreams();

/* The plan test reads the router; spread the real module, as every stub here does. */
const mockAny: any = mock;
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  usePathname: () => "/operate",
  useSearchParams: () => new URLSearchParams(),
}));

const FINANCE_RUNWAY_TARGETS: string[] = insightDatabase.financeStrategyMode.regimes.map((entry) => entry.runwayPosture);

/*
 * /operate leads with this week's rules (2026-10-07). It opened on an empty
 * stress-test form, with the area table — the pause and restart lines a reader
 * acts on — closed three steps down, and every closed step read as a title and
 * a sentence about the gesture. Read from the page model's element tree, not a
 * render: the stepper is a client component, and what is pinned here is what
 * the page hands it.
 */

/** The props a page hands every `component` in its tree, read without rendering it. */
const propsHandedTo = <P,>(node: ReactNode, component: (props: P) => ReactNode): P[] => {
  if (Array.isArray(node)) return node.flatMap((child: ReactNode) => propsHandedTo(child, component));
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  const own = node.type === component && isValidElement<P>(node) ? [node.props] : [];
  return [...own, ...propsHandedTo(node.props.children, component)];
};

type Props = { id?: string; className?: string; children?: ReactNode };

/** Every element in the tree, depth first, read without rendering. */
const elementsIn = (node: ReactNode): { type: unknown; props: Props }[] => {
  if (Array.isArray(node)) return node.flatMap((child: ReactNode) => elementsIn(child));
  if (!isValidElement<Props>(node)) return [];
  return [{ type: node.type, props: node.props }, ...elementsIn(node.props.children)];
};

const textIn = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map((child: ReactNode) => textIn(child)).join("");
  return isValidElement<Props>(node) ? textIn(node.props.children) : "";
};

const loadSteps = async () => {
  const { children } = await buildPlanningPageModel();
  const [stepper] = propsHandedTo(children, OperationsExecutionStepper);
  assert.ok(stepper, "the page hands the stepper its steps");
  return stepper.steps;
};

describe("/operate opening", () => {
  it("leads with each area's rule, then the lists, then the test, all open", async () => {
    const steps = await loadSteps();
    assert.deepEqual(
      steps.slice(0, 3).map((step) => [step.id, step.defaultOpen === true]),
      [
        ["ops-monthly-action-summary", true],
        ["ops-playbook", true],
        ["ops-decision-shield", true],
      ],
    );
    // The lead is the brief's own table.
    const [table] = propsHandedTo(steps[0]?.children, AreaTable);
    assert.ok(table, "the first step is the AreaTable");
    // The one line that can change each area (2026-12-22); every pause and restart line is listed
    // once on the page, beside the form that sets a reader's own.
    assert.equal(table.bothSides, undefined);
    // The rest wait for a click, and the index lists the steps in the order the page draws them.
    assert.ok(steps.slice(3).every((step) => !step.defaultOpen));
    const indexed = operationsSectionLinks.plan.map((link) => link.href.slice(1));
    assert.deepEqual(
      steps.map((step) => step.id),
      indexed.filter((id) => steps.some((step) => step.id === id)),
    );
  });

  /* Each step asks the question a reader would and answers it first (2026-11-25), and the
     index names each step by the short form of that question. The FAQ markup carries the same
     words; it named three questions no section asked until then. */
  it("heads each step with its question, answers it first, and marks up only what it prints", async () => {
    const { children, reportShellModel } = await buildPlanningPageModel();
    const [stepper] = propsHandedTo(children, OperationsExecutionStepper);
    assert.ok(stepper);
    const title = (id: string) => stepper.steps.find((step) => step.id === id)?.title;
    assert.equal(title("ops-monthly-action-summary"), "When does each area pause or restart?");
    assert.equal(title("ops-playbook"), "What should we stop, start and keep small?");
    assert.equal(title("ops-decision-shield"), "Check a decision");
    assert.equal(title("ops-finance-strategy"), "How much runway should we keep?");
    const description = (id: string) => stepper.steps.find((step) => step.id === id)?.description ?? "";
    assert.match(description("ops-playbook"), /^Stop [a-z].+, and start [a-z].+\.$/);
    assert.match(description("ops-monthly-action-summary"), /^At two different scores/);
    assert.deepEqual(
      operationsSectionLinks.plan.map((link) => link.label).slice(0, 5),
      ["When does each area pause?", "What do we stop and start?", "Check a decision", "Want your own numbers?", "How much runway?"],
    );
    const html = renderToStaticMarkup(createElement(Toast.Provider, null, createElement(Fragment, null, children)));
    const questions = assertQuestionsVisible(reportShellModel.payloads?.structuredData, html, { atLeast: 3 });
    assert.ok(!questions.some((question) => question.name === "How do I turn this week's guidance into a plan?"));
  });

  /* One check on the site (2026-12-23): the step mounts the brief's own box. A copied link is
     answered on the server, so it reads the same without script, and an old two-plan link offers
     both plans. */
  it("checks a decision with the brief's box, answered on arrival for a link that carries one", async () => {
    const boxFor = async (params: Record<string, string>) => {
      const { children } = await buildPlanningPageModel(Promise.resolve(params));
      const [stepper] = propsHandedTo(children, OperationsExecutionStepper);
      const step = stepper?.steps.find((candidate) => candidate.id === "ops-decision-shield");
      assert.ok(step?.hashAliases?.includes("ops-decision-shield-panel"), "old links to the panel still land");
      const [box] = propsHandedTo(step?.children, AskDecision);
      assert.ok(box, "the step mounts the box");
      return renderToStaticMarkup(createElement(Toast.Provider, null, createElement(AskDecision, box)));
    };
    const empty = await boxFor({ planMode: "dropdown", action: "HIRE" });
    assert.match(empty, /id="decision-shield"/);
    assert.doesNotMatch(empty, /data-ask-kind/, "an old pick-from-a-list link opens an empty box");
    const linked = await boxFor({ plan: "Hire two engineers at $180k each" });
    assert.match(linked, /value="Hire two engineers at \$180k each"/);
    assert.match(linked, /data-ask-kind="graded"/);
    assert.match(linked, /This week’s rule for Hiring/);
    const compared = await boxFor({ planMode: "compare", plan: "Hire two engineers", planB: "Hire two contractors month-to-month" });
    assert.match(compared, /Both plans in this link:/);
    assert.match(compared, />Hire two contractors month-to-month<\/a>/);
  });

  it("shows the default alert lines on the closed rules step", async () => {
    const steps = await loadSteps();
    const step = steps.find((candidate) => candidate.id === "ops-plan-lines");
    assert.ok(step?.preview, "the closed step carries a preview");
    const text = textIn(step.preview);
    assert.match(text, /Hiring: pause funding pressure > \d+ or risk appetite < \d+ · restart funding pressure < \d+ and risk appetite > \d+/);
    assert.match(text, /New bets: pause risk appetite < \d+/);
  });

  it("says on each closed step what is behind it, not what the gesture does", async () => {
    const steps = await loadSteps();
    const description = (id: string) => steps.find((step) => step.id === id)?.description ?? "";

    // The areas the form starts from, by name.
    assert.match(description("ops-plan-lines"), /^Start from the published rules for Hiring, .+ and New bets, /);
    // The quarter's runway target, from the same entry the panel draws.
    assert.match(description("ops-finance-strategy"), /\d+\+? months/);
    assert.ok(
      FINANCE_RUNWAY_TARGETS.includes(description("ops-finance-strategy")),
      "the finance step's line is a regime's runway target",
    );
    // No share step: /share holds every format, and the page links there once (2026-10-08).
    assert.ok(!steps.some((step) => step.id === "ops-export-briefs"), "the share step is back");

    for (const retired of [
      "Move the published pause and restart lines to fit your plan, and get an email the day one is crossed.",
      "Budget direction and cash timing for the quarter.",
      "Copy or download the brief in the format you need.",
    ]) {
      assert.ok(!steps.some((step) => step.description === retired), `"${retired}" is back`);
    }
  });
});

/*
 * The two blocks after the steps. Both carried `weather-panel`, whose padding
 * the report row zeroes for an unboxed section, so each drew a border against
 * its own text; the resources disclosure read "Resource templates and guides"
 * and nothing else. Since 2026-10-09 the warnings are unboxed, set off from the
 * steps by the same rule that separates them, with no kicker over the heading.
 */
describe("/operate tail", () => {
  /* A quiet week draws no warnings section and no outline link to it (2026-10-27): it
     drew a heading over "No warning this week", a section announcing it was empty. */
  it("sets the warnings off with a rule, not a card, and leaves a quiet week without the section", async () => {
    const { children, reportShellModel } = await buildPlanningPageModel();
    const section = elementsIn(children).find((element) => element.props.id === "ops-failure-patterns");
    const linked = reportShellModel.page.sectionLinks.some((link) => link.href === "#ops-failure-patterns");
    assert.equal(linked, Boolean(section), "the outline links the warnings exactly when they render");
    if (!section) return;
    assert.doesNotMatch(section.props.className ?? "", /\bweather-panel\b|\brounded|\bp-4\b/);
    assert.match(section.props.className ?? "", /\bborder-t\b/);
    assert.ok(!elementsIn(section.props.children).some((element) => /type-eyebrow/.test(element.props.className ?? "")), "no kicker over the heading");
    assert.ok(!textIn(section.props.children).includes("No warning this week"));
  });

  /* The "Resource templates and guides" disclosure listed the guides Guides lists, and
     the Share step offered four of /share's formats. Since 2026-10-08 the page ends on
     its risk checks; the closing "Share or embed this" card that followed them repeated
     the header's and the footer's way to /share and went on 2026-10-09. */
  it("ends on the risk checks, with no closing share card", async () => {
    const { children, reportShellModel } = await buildPlanningPageModel();
    assert.ok(!elementsIn(children).some((element) => element.type === "summary"), "no resources disclosure");
    assert.equal(reportShellModel.actions, undefined);
  });
});
