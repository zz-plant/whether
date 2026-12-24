import { getSourceDataBucket, readBriefSourceFile } from "../../../../../lib/report/brief/briefSourceData";
import { findPublishedBrief } from "../../../../../lib/report/brief/publishedBriefs";

const text = (message: string, status: number) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * The file a week was published with, byte for byte (`lib/report/brief/briefSourceData.ts`). Only files a
 * published record names are served, and only while they still match the hash it carries.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ week: string; file: string }> }) {
  const { week, file: name } = await params;
  const brief = findPublishedBrief(week.toLowerCase());
  const file = brief?.sourceFiles?.find((candidate) => candidate.name === name);
  if (!brief || !file) return text(`No source file named ${name} was saved for ${week}.`, 404);

  const bucket = getSourceDataBucket();
  const body = bucket ? await readBriefSourceFile(bucket, brief.slug, file) : null;
  if (!body) return text("This file cannot be read right now.", 503);

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="whether-${brief.slug}-${file.name}"`,
      "Access-Control-Allow-Origin": "*",
      ETag: `"${file.sha256}"`,
      "Cache-Control": "public, max-age=86400",
    },
  });
}
