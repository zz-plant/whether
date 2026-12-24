import { NextResponse } from "next/server";
import { assembleHomePage } from "../../../lib/report/home/homePageAssembler";
import { buildDecisionMemo } from "../../../lib/report/homeBrief/briefArtifactBuilder";

export const revalidate = 300;

export async function GET() {
  return NextResponse.json(buildDecisionMemo(await assembleHomePage({})));
}
