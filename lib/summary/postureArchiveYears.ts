/**
 * Year-level entry points for the posture archive, newest first.
 *
 * Deliberately split from `postureArchive.ts` so client components can link the
 * archive without pulling the full period index into their bundle.
 */
import { z } from "zod";
import rawYears from "../../data/posture_archive_years.json";

const PostureArchiveYearSchema = z.object({
  slug: z.string(),
  title: z.string(),
  operatorLabel: z.string(),
});

type PostureArchiveYear = z.infer<typeof PostureArchiveYearSchema>;

const parsePostureArchiveYears = (input: unknown): PostureArchiveYear[] => {
  const parsed = z.array(PostureArchiveYearSchema).safeParse(input);

  if (parsed.success) {
    return parsed.data;
  }

  console.error("Posture archive year index failed validation.", parsed.error.format());
  return [];
};

export const postureArchiveYears = parsePostureArchiveYears(rawYears);

export const buildPostureArchivePath = (slug: string) => `/history/${slug}` as const;

/*
 * What a period's page is about, in the words someone looking for that quarter types.
 * The scores read interest rates and credit markets, and the only test against startup fundraising
 * covers 2012 to 2024 (docs/research/premise-test-results.md). Before that the name would be wrong:
 * 1999 and 2000 score Freezing because rates were high, and startups raised more than ever.
 */
const FUNDING_TESTED_FROM = 2012;
export const historySubject = (year: number) =>
  year >= FUNDING_TESTED_FROM ? "Startup funding conditions" : "Interest rate and credit conditions";
