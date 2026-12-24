/**
 * Redo a published week's scores from its source file.
 *
 *   bun run brief:redo 2026-w52                 downloads the copy saved with the week
 *   bun run brief:redo 2026-w51 --file x.csv    uses a file you downloaded from Treasury
 *
 * The record in `data/published_briefs.json` names each saved file's SHA-256, so the download is
 * checked against this checkout, not against the site that served it. The rates are then read out
 * of the file and scored by this checkout's engine (`redoWeekFromFiles`).
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { redoWeekFromFiles } from "../lib/report/brief/briefSourceData";
import { buildPublishedBriefPath, findPublishedBrief } from "../lib/report/brief/publishedBriefs";
import { siteUrl } from "../lib/siteUrl";
import { buildTreasuryRatesEndpoint } from "../lib/treasury/treasuryDailyRates";

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const { values, positionals } = parseArgs({ allowPositionals: true, options: { file: { type: "string", multiple: true } } });
const slug = positionals[0]?.toLowerCase();
if (!slug) fail("Usage: bun run brief:redo <week, such as 2026-w51> [--file <Treasury CSV>]");
const brief = findPublishedBrief(slug ?? "") ?? fail(`No brief was published for ${slug}.`);

const downloadSaved = async () => {
  if (!brief.sourceFiles) {
    return fail(
      `${brief.slug} saved no source file. Download Treasury's from\n  ${buildTreasuryRatesEndpoint(Number(brief.recordDate.slice(0, 4)))}\nand pass it with --file.`,
    );
  }
  return Promise.all(
    brief.sourceFiles.map(async (file) => {
      const response = await fetch(`${siteUrl}${buildPublishedBriefPath(brief.slug)}/source/${file.name}`);
      if (!response.ok) return fail(`${file.name} answered HTTP ${response.status}.`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (createHash("sha256").update(bytes).digest("hex") !== file.sha256) return fail(`${file.name} does not match the SHA-256 in the record.`);
      console.log(`${file.name}: SHA-256 matches the record.`);
      return new TextDecoder().decode(bytes);
    }),
  );
};

const csvs = values.file ? await Promise.all(values.file.map((path) => readFile(path, "utf8"))) : await downloadSaved();
const redo = redoWeekFromFiles(brief, csvs);
if (!redo.ok) fail(`Not redone: ${redo.reason}.`);
else {
  const { rates, scores } = redo;
  console.log(`Rates on ${rates.date}: 1-month ${rates.oneMonth}%, 2-year ${rates.twoYear}%, 10-year ${rates.tenYear}%.`);
  console.log(`Funding pressure ${scores.tightness}, risk appetite ${scores.riskAppetite}: the scores ${brief.slug} published.`);
}
