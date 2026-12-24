import { cache } from "react";
import { cookies } from "next/headers";
import { assembleHomePage } from "./homePageAssembler";
import type { HomePageSearchParams } from "./homeMetadata";
import { parseOperatorContextFromCookies } from "../company/operatorContext";

// Cadence data does not load here either — but it no longer needs to. The non-weekly
// lead is derived from this assembly's own `assessment` and provenance
// (`lib/report/home/cadenceCallModel.ts`), so it costs no extra fetch and renders under
// fallback. It used to await the whole agent-interface payload behind Suspense, whose
// failure was swallowed, which is why every cadence tab served the same page.
async function loadHomePageAssemblyUncached(
  searchParams?: HomePageSearchParams,
) {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const operatorContext = parseOperatorContextFromCookies(cookieHeader);

  const homepage = await assembleHomePage({ searchParams, operatorContext });

  const reportData = homepage.reportResult.ok
    ? homepage.reportResult.data
    : homepage.reportResult.fallback;

  return {
    homepage,
    reportData,
    operatorContext,
  };
}

const parseHomePageSearchParamsJson = (json: string): HomePageSearchParams | undefined => {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return undefined;
    const params: HomePageSearchParams = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string") params[key] = value;
    }
    return params;
  } catch {
    return undefined;
  }
};

/* Metadata and the page body both resolve the same assembly. Keyed by the serialized
   search params so the two callers share one build even when Next hands each a distinct
   params object; React's cache scopes it to the request. */
const loadHomePageAssemblyMemoized = cache(async (searchParamsJson: string) => {
  return loadHomePageAssemblyUncached(parseHomePageSearchParamsJson(searchParamsJson));
});

export async function loadHomePageAssembly(
  searchParams?: HomePageSearchParams,
) {
  return loadHomePageAssemblyMemoized(JSON.stringify(searchParams ?? null));
}
