import { fetchWithTimeout } from "../fetchWithTimeout";
import { releaseBody } from "../marketData/upstream";
import { readSetting } from "../runtime/settings";
import { siteUrl } from "../siteUrl";

/**
 * IndexNow: tell Bing and Yandex a URL changed instead of waiting for a crawl.
 *
 * Google does not use IndexNow, so this is a supplement to the sitemap, not a
 * replacement. It is a no-op without `INDEXNOW_KEY`, which only production sets
 * (cloudflare.config.ts), so a branch, a test or a dev server announces nothing.
 */
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/**
 * Where the key file is served: `public/<key>.txt`, at the root. IndexNow lets a key file cover
 * only the addresses under its own folder. Until 2026-12-29 it was served from `/indexnow/`, so
 * it would have covered none of the site's pages.
 */
const indexNowKeyLocation = (key: string): string => `${siteUrl}/${key}.txt`;

type IndexNowResult = {
  submitted: number;
  status?: number;
  /** Nothing was asked of IndexNow: no key, or nothing to send. */
  skipped?: string;
  /** The request got no answer. */
  error?: string;
};

export const submitIndexNow = async (
  urls: readonly string[],
  { key = readSetting("INDEXNOW_KEY"), fetchImpl = fetch }: {
    key?: string | null;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<IndexNowResult> => {
  if (!key) return { submitted: 0, skipped: "no INDEXNOW_KEY" };

  const host = new URL(siteUrl).host;
  const urlList = [...new Set(urls)].filter((url) => {
    try {
      return new URL(url).host === host;
    } catch {
      return false;
    }
  });

  if (urlList.length === 0) return { submitted: 0, skipped: "no same-host urls" };

  try {
    /* Bounded: a ping that never answers would otherwise hold the cron step or the
       publish that sent it until their own deadline. */
    const response = await fetchWithTimeout(fetchImpl, INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: indexNowKeyLocation(key), urlList }),
    });
    await releaseBody(response);
    return { submitted: urlList.length, status: response.status };
  } catch {
    /* A failed ping must not fail the publish that triggered it. */
    return { submitted: 0, error: "IndexNow did not answer" };
  }
};
