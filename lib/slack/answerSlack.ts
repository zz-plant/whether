import { matchDecisionPage } from "../../app/answers/decisionPages";
import { loadAgentInterfaceContext } from "../agentInterface";
import { buildAgentState } from "../agentState";
import { describeStandupStatus } from "../report/changes/decisionMovement";
import { buildCallChangeLine } from "../report/data/reportEvidence";
import { loadWeeklyBriefSnapshot } from "../report/brief/weeklyBriefSnapshot";
import { buildSlackPlanReply, buildSlackStandupReply, SLACK_HELP, type SlackReply } from "./planCheck";

/** This week's reading, loaded, in the words a Slack reply needs. */
const loadSlackReading = async (route: string) => {
  const context = await loadAgentInterfaceContext(route);
  const state = buildAgentState(context);
  return {
    state,
    reading: { assessment: context.reportData.assessment, recordDateLabel: context.reportData.recordDateLabel, current: state.automation.ready },
  };
};

/** The reply to a plan, from the slash command or a message. */
export const answerSlackPlan = async (text: string, route: string): Promise<SlackReply> => {
  if (text.trim() === "") return SLACK_HELP;
  const { reading } = await loadSlackReading(route);
  return buildSlackPlanReply({ text, reading, findAnswer: matchDecisionPage });
};

const answerSlackStandup = async (route: string): Promise<SlackReply> => {
  const [{ state, reading }, { snapshot }] = await Promise.all([loadSlackReading(route), loadWeeklyBriefSnapshot(undefined, { route })]);
  return buildSlackStandupReply({
    status: describeStandupStatus({
      regime: reading.assessment.regime,
      change: snapshot.homeBriefModel.weeklyLeadershipSummary.guidanceChange,
      policyOverrideActive: snapshot.weeklyCall.policyOverrideActive,
    }),
    onHold: state.areas.filter((area) => area.state === "pause").map((area) => area.label),
    changesIf: buildCallChangeLine({ weeklyCall: snapshot.weeklyCall, assessment: reading.assessment }),
    reading,
  });
};

/** What `/whether …` answers: help, the standup, or the words after it as a plan. */
export const answerSlackCommand = async (text: string, route: string): Promise<SlackReply> => {
  const word = text.trim().toLowerCase();
  if (word === "" || word === "help") return SLACK_HELP;
  return word === "standup" ? answerSlackStandup(route) : answerSlackPlan(text, route);
};
