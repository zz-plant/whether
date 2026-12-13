import { WHETHER_LOGO_SVG, buildSvgResponse } from "../brandAssets";

export function GET() {
  return buildSvgResponse(WHETHER_LOGO_SVG);
}
