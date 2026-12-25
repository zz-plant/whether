#!/usr/bin/env bun
/**
 * Updates every pinned result to what the code produces now, and prints what moved.
 *
 *   bun run pins                    update them
 *   bun run pins --dry-run          print what would move, and leave the files alone
 *   bun run pins --raise "<why>"    also raise the homepage's budget, and record the reason
 *
 * Two files are pinned: every text the week leaves the site in
 * (`tests/fixtures/briefFormats.golden.json`) and how much the homepage holds
 * (`scripts/home-load.budget.json`). Each used to have its own command and its own hand edit,
 * and 32 commits in the 60 days before 2026-12-24 touched each. Read what this prints as the
 * review: a line you did not mean to move is the bug the pin is there to catch.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";

import {
  describeBreaches,
  findBudgetBreaches,
  HOME_LOAD_BASELINE,
  HOME_LOAD_BUDGET_PATH,
  readOfflineHomeLoad,
  type HomeLoadMeasure,
} from "./check-home-load.ts";
import { formatPinnedChanges, pinnedChanges } from "./pinned-changes.ts";

const FORMATS_PATH = "tests/fixtures/briefFormats.golden.json";
const FORMATS_TEST = "tests/lib/export/briefFormatsPinned.test.ts";
const RAISES_PATH = "docs/decisions/home-load-budget.md";

const formatsSchema = z.record(z.string(), z.record(z.string(), z.string()));
const say = (line: string) => void process.stdout.write(`${line}\n`);

const updateFormats = (dryRun: boolean): boolean => {
  const before = readFileSync(FORMATS_PATH, "utf8");
  const run = spawnSync(process.execPath, ["scripts/run-tests.ts", FORMATS_TEST], {
    encoding: "utf8",
    env: { ...process.env, WHETHER_UPDATE_BRIEF_GOLDEN: "1" },
  });
  const after = readFileSync(FORMATS_PATH, "utf8");
  if (run.status !== 0) {
    writeFileSync(FORMATS_PATH, before);
    say(`${run.stdout}${run.stderr}`);
    say(`[pins] ${FORMATS_TEST} failed before it could render every format, so ${FORMATS_PATH} is unchanged.`);
    return false;
  }
  if (dryRun) writeFileSync(FORMATS_PATH, before);
  const changes = pinnedChanges(formatsSchema.parse(JSON.parse(before)), formatsSchema.parse(JSON.parse(after)));
  if (changes.length === 0) say(`[pins] ${FORMATS_PATH}: nothing moved.`);
  else {
    say(`[pins] ${FORMATS_PATH}: ${changes.length} change(s)${dryRun ? ", not written" : ""}, most widely printed first.`);
    say(formatPinnedChanges(changes));
  }
  return true;
};

const today = () => new Date().toISOString().slice(0, 10);

const updateHomeLoad = (dryRun: boolean, raise: string | null): boolean => {
  const { reading, output } = readOfflineHomeLoad();
  if (reading === null) {
    say(output);
    say(`[pins] the homepage could not be measured, so ${HOME_LOAD_BUDGET_PATH} is unchanged.`);
    return false;
  }
  const breaches = findBudgetBreaches(reading.measure, HOME_LOAD_BASELINE);
  const isRaised = (metric: string) => breaches.some((breach) => breach.metric === metric);
  const next: HomeLoadMeasure = { ...reading.measure };
  if (raise === null) for (const { metric, baseline } of breaches) next[metric] = baseline;

  const moved = Object.entries(next).flatMap(([metric, value]) => {
    const was = Object.entries(HOME_LOAD_BASELINE).find(([name]) => name === metric)?.[1];
    return was === undefined || was === value ? [] : [{ metric, was, value }];
  });
  if (moved.length > 0) {
    if (!dryRun) writeFileSync(HOME_LOAD_BUDGET_PATH, `${JSON.stringify(next, null, 2)}\n`);
    say(`[pins] ${HOME_LOAD_BUDGET_PATH}${dryRun ? ", not written" : ""}:`);
    for (const { metric, was, value } of moved) say(`  ${metric}: ${was} to ${value}`);
  } else if (breaches.length === 0) say(`[pins] ${HOME_LOAD_BUDGET_PATH}: nothing moved.`);

  if (breaches.length === 0) return true;
  if (raise === null) {
    say(describeBreaches(breaches));
    return false;
  }
  if (!dryRun) {
    const raised = moved.filter(({ metric }) => isRaised(metric)).map(({ metric, was, value }) => `${metric} ${was} → ${value}`);
    appendFileSync(RAISES_PATH, `- ${raised.join(", ")} (${today()}): ${raise}\n`);
    say(`[pins] recorded why in ${RAISES_PATH}.`);
  }
  return true;
};

const main = (args: string[]): number => {
  const dryRun = args.includes("--dry-run");
  const raiseAt = args.indexOf("--raise");
  const raise = raiseAt === -1 ? null : (args[raiseAt + 1]?.trim() ?? "");
  if (raise !== null && (raise === "" || raise.startsWith("--"))) {
    say('[pins] --raise needs the reason, in quotes: bun run pins --raise "the owner asked for a second chart".');
    return 2;
  }
  /* Both run even when the first fails: one pass should say everything there is to fix. */
  const formats = updateFormats(dryRun);
  const homeLoad = updateHomeLoad(dryRun, raise);
  return formats && homeLoad ? 0 : 1;
};

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
