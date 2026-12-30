/**
 * WeeklyBriefFreezeWorkflow — records this week's brief into the citable archive.
 *
 * The binding exists in every environment; the Monday cron starts an instance wherever
 * WHETHER_BRIEF_FREEZE_WORKFLOW=1 (production and the preview lane), and the daily cron starts
 * another on each later night the week is still missing. It replaces the scheduled routine
 * that ran `scripts/freezeWeeklyBrief.ts` in a sandbox whose egress proxy denies FRED: every
 * one of those runs failed before it had a week to write, and the archive that is meant to
 * prove weekly cadence stayed at one entry. The output is a pull request; where
 * WHETHER_AUTOMERGE_DATA_PRS=1 the Workflow merges it once Cloudflare's branch build of it is
 * green (worker/workflows/landDataPullRequest.ts), and otherwise a person does.
 *
 * Written to be promoted without a sequencing rule. Production reaches this code the moment
 * the flag is set, and GITHUB_TOKEN is a secret set separately, so the two can arrive in
 * either order: the missing one is refused at the first line of `freeze` and named in the
 * `brief-freeze` row, rather than discovered after a live read and five hourly retries.
 *
 * The first step is the one that used to fail, so it is the one with the patient retry: if
 * the live read is not publishable yet — fallback data, a stale record date — the step
 * throws and the platform tries again an hour later, up to five times, which no cron step
 * bounded to sixty seconds could do. The remaining steps are the same GitHub sequence the
 * regime-history Workflow uses, with the same reasons for reading the base branch at run time.
 *
 * Between them, and only for a week the base does not carry yet, it saves Treasury's rates file
 * for the week to R2 (lib/report/brief/briefSourceData.ts) and names it in the record. That step may
 * fail without costing the week: the brief is published either way, and a missing file reports
 * itself in its own `brief-source-file` row and notice.
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { runWithRequestContext } from "../../lib/runtime/requestContext";
import { writeAnalytics } from "../../lib/telemetry/analyticsEngine";
import { GitHubRepoClient } from "../../lib/github/repoClient";
import { sendOpsFailureNotice } from "../../lib/delivery/opsNotice";
import { recordRunOutcome } from "../../lib/delivery/runOutcomes";
import { assembleCurrentWeekBrief } from "../../lib/report/brief/publishedBriefRecord";
import { getSourceDataBucket, saveBriefSourceFiles } from "../../lib/report/brief/briefSourceData";
import type { PublishedBrief } from "../../lib/report/brief/publishedBriefs";
import {
  buildPublishedBriefUpdateAgainstBase,
  openPublishedBriefPullRequest,
  PUBLISHED_BRIEFS_FILE_PATH,
  type OpenPublishedBriefPullRequestResult,
} from "../../lib/report/brief/publishedBriefPullRequest";
import { isDataPullRequestAutoMergeOn, landDataPullRequest } from "./landDataPullRequest";
import { stepsWithBindings } from "./stepsWithBindings";
import { DEFAULT_GITHUB_REPOSITORY } from "./regimeHistoryRefresh";

type WeeklyBriefFreezeWorkflowEnv = Record<string, unknown> & {
  GITHUB_TOKEN?: string;
  GITHUB_REPOSITORY?: string;
  WHETHER_AUTOMERGE_DATA_PRS?: string;
};

type WeeklyBriefFreezeResult = OpenPublishedBriefPullRequestResult & { merged?: boolean };

type WeeklyBriefFreezeWorkflowParams = {
  /** Base branch for the pull request. Defaults to main. */
  base?: string;
};

/** Five hourly attempts covers a data provider that is down for a Monday afternoon. */
const ASSEMBLE_RETRIES = { limit: 5, delay: "1 hour", backoff: "constant" as const };

/** Ten minutes in all: the week's brief waits on this step, and is published without the file after it. */
const SOURCE_FILE_RETRIES = { limit: 2, delay: "5 minutes", backoff: "constant" as const };

export class WeeklyBriefFreezeWorkflow extends WorkflowEntrypoint<WeeklyBriefFreezeWorkflowEnv, WeeklyBriefFreezeWorkflowParams> {
  async run(
    event: WorkflowEvent<WeeklyBriefFreezeWorkflowParams>,
    step: WorkflowStep,
  ): Promise<WeeklyBriefFreezeResult> {
    return runWithRequestContext({ env: this.env }, async () => {

    const startedAt = Date.now();
    try {
      const result = await this.freeze(event, stepsWithBindings(step, this.env));
      /*
       * The trial could not conclude without this. The cron records that it
       * *started* a workflow and nothing recorded what the workflow did, so the
       * trust page's "Scheduled runs" showed a green Monday row whether the week
       * was frozen, refused as stale, or retried for five hours and gave up. A
       * step that reports success for work it did not observe is worse than one
       * that reports nothing, because it is read as evidence.
       */
      const durationMs = Date.now() - startedAt;
      writeAnalytics(
        "cron-step",
        {
          step: "brief-freeze",
          ok: true,
          detail: result.merged ? "pull request merged" : result.opened ? "pull request opened" : result.reason,
          durationMs,
        },
        { doubles: [1, durationMs] },
      );
      await recordRunOutcome("brief-freeze", [], { durationMs });
      return result;
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      writeAnalytics(
        "cron-step",
        { step: "brief-freeze", ok: false, error: error instanceof Error ? error.message : "Unknown error", durationMs },
        { doubles: [0, durationMs] },
      );
      await recordRunOutcome("brief-freeze", [{ step: "brief-freeze" }], { durationMs });
      /* The freeze fails hours after the cron that started it, so the cron's own notice has
         already gone out green; this is the only message that says the week was not frozen. */
      await sendOpsFailureNotice({
        run: "Weekly brief freeze",
        failures: [{ step: "brief-freeze", error: error instanceof Error ? error.message : "Unknown error" }],
      });
      throw error;
    }
    });
  }

  /**
   * The live read, as a seam.
   *
   * A test needs to drive the outcome reporting through both a refusal and a
   * missing token, and the alternative was `mock.module` on
   * `publishedBriefRecord` — which patches the registry process-wide and broke
   * `publishedBriefPullRequest.test.ts` the moment both files ran together, in
   * exactly the way docs/agents/lessons/automation-and-deploy-gate.md records. One overridable method costs less than a
   * suite that passes on ordering luck.
   */
  protected assembleWeek(): ReturnType<typeof assembleCurrentWeekBrief> {
    return assembleCurrentWeekBrief({ route: "workflow:brief-freeze" });
  }

  /**
   * The record with the source file it was published with, or the record as it came when the
   * file could not be kept. Reported here rather than thrown: the published week is worth more
   * than its attachment, and nothing adds the file later.
   */
  private async withSourceFiles(record: PublishedBrief, step: WorkflowStep): Promise<PublishedBrief> {
    try {
      const sourceFiles = await step.do("save Treasury's rates file for the week", { retries: SOURCE_FILE_RETRIES }, async () => {
        const bucket = getSourceDataBucket();
        if (!bucket) throw new Error("WHETHER_SOURCE_DATA is not bound");
        const saved = await saveBriefSourceFiles({ record, bucket });
        writeAnalytics("cron-step", { step: "brief-source-file", ok: true }, { doubles: [1] });
        return saved;
      });
      return { ...record, sourceFiles };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      /* A step, because Cloudflare runs everything outside one again whenever the Workflow wakes
         from a wait: on Dec 30, 2026 this email went out twice, five minutes apart. */
      await step.do("report the missing rates file", async () => {
        writeAnalytics("cron-step", { step: "brief-source-file", ok: false, error: message }, { doubles: [0] });
        await sendOpsFailureNotice({
          run: `Weekly brief freeze, ${record.slug}. The brief is still being published, without its source file.`,
          failures: [{ step: "brief-source-file", error: message }],
        });
      });
      return record;
    }
  }

  private async freeze(
    event: WorkflowEvent<WeeklyBriefFreezeWorkflowParams>,
    step: WorkflowStep,
  ): Promise<WeeklyBriefFreezeResult> {
    /*
     * Checked before any work, not between the read and the pull request.
     *
     * Fail loudly either way: a workflow that cannot open its pull request has not done
     * its job, and a silent skip is what left the archive at one week with nothing on
     * /trust to say so. But the order matters once the flag is on in production, where
     * the token is a secret an operator sets separately. Below the assemble step, a
     * missing token costs a live provider read and — when the data is not publishable
     * yet — five hourly retries, so the run reports "gave up after five hours" at 7pm
     * for a fact that was true at 2pm. Above it, the failing `brief-freeze` row names
     * the missing secret within seconds of the hand-off.
     */
    const token = this.env.GITHUB_TOKEN;
    if (!token) {
      throw new Error("GITHUB_TOKEN is not configured; the week cannot be recorded in the repository");
    }

    const assembled = await step.do("assemble this week's brief from live data", { retries: ASSEMBLE_RETRIES }, async () => {
      const result = await this.assembleWeek();
      if (!result.ok) {
        throw new Error(`not ready to publish: ${result.reason}`);
      }
      return { record: result.record, slug: result.slug };
    });

    const client = new GitHubRepoClient({ token, repository: this.env.GITHUB_REPOSITORY ?? DEFAULT_GITHUB_REPOSITORY });
    const base = event.payload?.base ?? "main";
    const retries = { retries: { limit: 3, delay: "30 seconds", backoff: "exponential" as const } };

    const alreadyPublished = { opened: false as const, reason: `${base} already carries week ${assembled.slug}` };
    const isNew = await step.do("check the archive on the base branch", retries, async () =>
      (await buildPublishedBriefUpdateAgainstBase({ client, base, record: assembled.record })).changed,
    );
    /* Before the file is fetched: a week already published never gains one after the fact. */
    if (!isNew) return alreadyPublished;

    const record = await this.withSourceFiles(assembled.record, step);
    const update = await step.do("merge it over the archive on the base branch", retries, () =>
      buildPublishedBriefUpdateAgainstBase({ client, base, record }),
    );
    if (!update.changed) return alreadyPublished;

    const opened = await step.do("open the pull request", retries, () => openPublishedBriefPullRequest({ client, update, base }));
    if (!opened.opened || !isDataPullRequestAutoMergeOn(this.env)) return opened;

    await landDataPullRequest({
      step,
      client,
      number: opened.pullRequest.number,
      paths: [PUBLISHED_BRIEFS_FILE_PATH],
      title: `chore: freeze the ${assembled.slug} brief (#${opened.pullRequest.number})`,
    });
    return { ...opened, merged: true };
  }
}
