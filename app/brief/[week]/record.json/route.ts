import publishedBriefs from "../../../../data/published_briefs.json";

/**
 * A published brief as the record stores it, key for key: the file entry itself, before any
 * parsing, so it can be laid beside the same entry in the public repository
 * (`lib/report/brief/briefTamperCheck.ts`).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ week: string }> }) {
  const { week } = await params;
  const record = publishedBriefs.find((entry) => entry.slug === week.toLowerCase());
  const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache" };
  if (!record) return Response.json({ error: "not_found", message: `No brief was published as ${week}.` }, { status: 404, headers });
  return Response.json(record, { headers });
}
