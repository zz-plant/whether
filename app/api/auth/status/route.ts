import { NextResponse } from "next/server";
import { constantTimeCompare } from "../../../../lib/constantTimeCompare";
import { readSetting } from "../../../../lib/runtime/settings";

export const runtime = "edge";
export const revalidate = 0;
export const dynamic = "force-dynamic";

/* The Worker binding first, then the environment (lib/runtime/settings.ts). Reading
   `process.env` alone missed a key set as a binding and refused every token. */
const readServerToken = () => readSetting("WHETHER_API_KEY") ?? readSetting("WHETHER_TOKEN");

const parseBearerToken = (value: string | null) => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.toLowerCase().startsWith("bearer ")) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : null;
};

export async function GET(request: Request) {
  const serverToken = readServerToken();
  const token = parseBearerToken(request.headers.get("authorization"));

  if (!token) {
    return NextResponse.json({ error: "missing_token" }, { status: 401 });
  }

  if (!serverToken || !constantTimeCompare(token, serverToken)) {
    return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  }

  return NextResponse.json({ ok: true, authenticated: true });
}
