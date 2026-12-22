// Throwaway: can a Cloudflare build read the live pages? Never merged.
import { missingSmokeMarkers, SMOKE_PAGE_CHECKS } from "./smoke-page-checks.mjs";
let bad = 0;
for (const check of SMOKE_PAGE_CHECKS) {
  const response = await fetch(`https://whether.work${check.path}`, { headers: { "user-agent": "Whether-Release-Check/1.0 (+https://github.com/zz-plant/whether)", accept: "text/html" } });
  const missing = missingSmokeMarkers(await response.text(), check);
  console.log(check.path, response.status, missing);
  if (response.status !== 200 || missing.length > 0) bad += 1;
}
process.exit(bad === 0 ? 0 : 1);
