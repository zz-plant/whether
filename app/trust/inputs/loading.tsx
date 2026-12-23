import { RouteLoadingShell } from "../../components/routeLoadingShell";
import { INPUTS_PAGE_PATH, INPUTS_PAGE_TITLE } from "./inputsPageModel";

export default function Loading() {
  return <RouteLoadingShell currentPath={INPUTS_PAGE_PATH} pageTitle={INPUTS_PAGE_TITLE} />;
}
