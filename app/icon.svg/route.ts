import { WHETHER_ICON_SVG, buildSvgResponse } from "../brandAssets";

export function GET() {
  return buildSvgResponse(WHETHER_ICON_SVG);
}
