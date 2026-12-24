import { BeeScene } from "../lib/image/beeMascot";
import { loadCurrentRegime } from "../lib/report/data/currentRegime";

/**
 * The 404's bee, posed by this week's label (2026-12-08). Its own async component
 * inside a Suspense boundary, so the 404 stays a synchronous page: the not-found
 * boundary is rendered into every route's tree, and an async one there let a page
 * start streaming before its own `redirect()` and send a meta refresh instead of a
 * redirect status (`/brief` did). On a failed or slow read it draws nothing.
 */
export const NotFoundBee = async () => {
  const regime = await loadCurrentRegime("/404");
  return regime ? <BeeScene regime={regime} size={128} motion /> : null;
};
