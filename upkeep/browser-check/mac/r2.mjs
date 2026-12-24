/**
 * Reads and writes one private R2 bucket over its S3 address, signed with Node's own crypto so the
 * Mac needs nothing installed. A token made for one bucket works only on this address, not on
 * Cloudflare's REST API.
 */
import { createHash, createHmac } from "node:crypto";

const hex = (value) => createHash("sha256").update(value).digest("hex");
const hmac = (key, value) => createHmac("sha256", key).update(value).digest();

/** AWS Signature Version 4 for a request with no query. `path` holds only characters that need no escaping. */
export function signRequest({ method, host, path, body = "", accessKeyId, secretAccessKey, region = "auto", now = new Date() }) {
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const scope = `${time.slice(0, 8)}/${region}/s3/aws4_request`;
  const payload = hex(body);
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const request = [method, path, "", `host:${host}`, `x-amz-content-sha256:${payload}`, `x-amz-date:${time}`, "", signedHeaders, payload].join("\n");
  const key = [time.slice(0, 8), region, "s3", "aws4_request"].reduce(hmac, `AWS4${secretAccessKey}`);
  const signature = createHmac("sha256", key).update(["AWS4-HMAC-SHA256", time, scope, hex(request)].join("\n")).digest("hex");
  return {
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    "x-amz-content-sha256": payload,
    "x-amz-date": time,
  };
}

/** @param {{ endpoint: string, bucket: string, accessKeyId: string, secretAccessKey: string }} access */
export function openBucket({ endpoint, bucket, accessKeyId, secretAccessKey }) {
  const send = async (method, key, body) => {
    const url = new URL(`/${bucket}/${key}`, endpoint);
    const headers = signRequest({ method, host: url.host, path: url.pathname, body, accessKeyId, secretAccessKey });
    const response = await fetch(url, { method, headers, ...(body === undefined ? {} : { body }), signal: AbortSignal.timeout(60_000) });
    if (response.status === 404 && method === "GET") return null;
    if (response.status === 401 || response.status === 403) throw new Error("Cloudflare refused the key. It may have expired or been deleted.");
    if (!response.ok) throw new Error(`Cloudflare storage answered ${response.status}.`);
    return Buffer.from(await response.arrayBuffer());
  };
  return { get: (key) => send("GET", key), put: (key, body) => send("PUT", key, body) };
}
